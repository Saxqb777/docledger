import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/lib/env";
import {
  ExtractionOutputSchema,
  type ExtractionOutput,
  extractionJsonSchema,
} from "./schema";
import { SYSTEM_PROMPT, USER_PROMPT, buildRepairPrompt } from "./prompts";

const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

const TOOL_NAME = "propose_record_schema";
const MAX_REPAIR_ATTEMPTS = 2;

export interface ExtractionResult {
  output: ExtractionOutput;
  inputTokens: number;
  outputTokens: number;
  modelUsed: string;
  rawInput: unknown;
}

// Extract structured data from a document buffer.
// PDFs are sent as native `document` blocks (Claude reads every page's
// image + text layer automatically). Images are sent as `image` blocks.
// On malformed output the model is prompted to self-correct up to
// MAX_REPAIR_ATTEMPTS times before the caller receives an error.
export async function extractDocument(
  buffer: Buffer,
  mimeType: string,
): Promise<ExtractionResult> {
  const model = env.EXTRACTION_MODEL;
  const b64 = buffer.toString("base64");

  // JSON Schema for the forced tool (derived from Zod schema — single source)
  const toolInputSchema = extractionJsonSchema as {
    definitions?: unknown;
    properties?: unknown;
    required?: unknown;
  };

  const tool: Anthropic.Tool = {
    name: TOOL_NAME,
    description:
      "Extract all structured fields from the document and propose a record schema.",
    input_schema: {
      type: "object",
      properties: (toolInputSchema.properties ?? {}) as Record<string, unknown>,
      required: (toolInputSchema.required ?? []) as string[],
    },
  };

  // Build typed first-turn message content
  function buildFirstTurnContent(): Anthropic.MessageParam {
    const textBlock: Anthropic.TextBlockParam = { type: "text", text: USER_PROMPT };

    if (mimeType === "application/pdf") {
      // PDF sent as a document block (Claude reads every page image + text layer)
      const docBlock = {
        type: "document" as const,
        source: {
          type: "base64" as const,
          media_type: "application/pdf" as const,
          data: b64,
        },
      };
      // The Anthropic SDK types don't yet export DocumentBlockParam; cast safely.
      return {
        role: "user",
        content: [docBlock as unknown as Anthropic.ImageBlockParam, textBlock],
      };
    } else {
      const imageBlock: Anthropic.ImageBlockParam = {
        type: "image",
        source: {
          type: "base64",
          media_type: mimeType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
          data: b64,
        },
      };
      return { role: "user", content: [imageBlock, textBlock] };
    }
  }

  const messages: Anthropic.MessageParam[] = [buildFirstTurnContent()];

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let lastRawInput: unknown = null;

  for (let attempt = 0; attempt <= MAX_REPAIR_ATTEMPTS; attempt++) {
    const response = await anthropic.messages.create({
      model,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: [tool],
      tool_choice: { type: "tool", name: TOOL_NAME },
      messages,
    });

    totalInputTokens += response.usage.input_tokens;
    totalOutputTokens += response.usage.output_tokens;

    // Find the tool_use block
    const toolUse = response.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );

    if (!toolUse) {
      if (attempt === MAX_REPAIR_ATTEMPTS) {
        throw new Error(
          "Model did not return a tool_use block after all repair attempts.",
        );
      }
      messages.push(
        { role: "assistant", content: response.content },
        {
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: "missing",
              content: buildRepairPrompt(
                "No tool_use block was returned. You must call propose_record_schema.",
              ),
              is_error: true,
            },
          ],
        },
      );
      continue;
    }

    lastRawInput = toolUse.input;

    // Validate with Zod — second belt, catches schema drift and invalid enums
    const parsed = ExtractionOutputSchema.safeParse(toolUse.input);
    if (parsed.success) {
      return {
        output: parsed.data,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        modelUsed: model,
        rawInput: lastRawInput,
      };
    }

    if (attempt === MAX_REPAIR_ATTEMPTS) {
      throw new Error(
        `Extraction output failed Zod validation after all repair attempts: ${parsed.error.message}`,
      );
    }

    // Feed validation error back so the model self-corrects
    messages.push(
      { role: "assistant", content: response.content },
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: toolUse.id,
            content: buildRepairPrompt(parsed.error.message),
            is_error: true,
          },
        ],
      },
    );
  }

  throw new Error("Extraction failed unexpectedly.");
}
