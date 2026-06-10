import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { env } from "@/lib/env";

const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

const CLASSIFY_TOOL = "classify_document";

const ClassificationOutputSchema = z.object({
  matched_record_type_id: z
    .string()
    .nullable()
    .describe("ID of the best-matching existing record type, or null if none"),
  match_confidence: z
    .number()
    .min(0)
    .max(1)
    .describe("Confidence that this doc matches the named type"),
  document_label: z.string().min(1).describe("Short human label, e.g. 'Invoice'"),
  proposed_schema: z
    .array(z.string())
    .describe("List of field names the AI expects to find in this document"),
});

export type ClassificationOutput = z.infer<typeof ClassificationOutputSchema>;

const classifyJsonSchema = zodToJsonSchema(ClassificationOutputSchema, {
  name: CLASSIFY_TOOL,
  $refStrategy: "none",
}) as { properties?: unknown; required?: unknown };

export interface ClassifyDocumentInput {
  buffer: Buffer;
  mimeType: string;
  existingTypes: { id: string; name: string }[];
}

export async function classifyDocument(
  input: ClassifyDocumentInput,
): Promise<ClassificationOutput & { inputTokens: number; outputTokens: number; modelUsed: string }> {
  const model = env.EXTRACTION_MODEL;
  const b64 = input.buffer.toString("base64");

  const typeList =
    input.existingTypes.length > 0
      ? input.existingTypes.map((t) => `- id: "${t.id}", name: "${t.name}"`).join("\n")
      : "(none yet)";

  const systemPrompt = `You are a document classifier. Your job is to:
1. Look at the document and determine what type it is.
2. Match it against the provided list of existing record types (case-insensitive name match).
3. If a match exists AND confidence >= 0.8, return that type's ID in matched_record_type_id.
4. If no match or confidence < 0.8, return null for matched_record_type_id.
5. Always return a document_label (short, human-readable) and proposed_schema (field names you expect).

Existing record types:
${typeList}

Call the classify_document tool with your assessment.`;

  const tool: Anthropic.Tool = {
    name: CLASSIFY_TOOL,
    description: "Classify the document type and match against existing record types.",
    input_schema: {
      type: "object",
      properties: (classifyJsonSchema.properties ?? {}) as Record<string, unknown>,
      required: (classifyJsonSchema.required ?? []) as string[],
    },
  };

  let docContent: Anthropic.MessageParam;
  if (input.mimeType === "application/pdf") {
    docContent = {
      role: "user",
      content: [
        {
          type: "document" as const,
          source: { type: "base64" as const, media_type: "application/pdf" as const, data: b64 },
        } as unknown as Anthropic.ImageBlockParam,
        { type: "text", text: "Classify this document." },
      ],
    };
  } else {
    docContent = {
      role: "user",
      content: [
        {
          type: "image",
          source: {
            type: "base64",
            media_type: input.mimeType as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
            data: b64,
          },
        } as Anthropic.ImageBlockParam,
        { type: "text", text: "Classify this document." },
      ],
    };
  }

  const response = await anthropic.messages.create({
    model,
    max_tokens: 1024,
    system: systemPrompt,
    tools: [tool],
    tool_choice: { type: "tool", name: CLASSIFY_TOOL },
    messages: [docContent],
  });

  const toolUse = response.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
  );
  if (!toolUse) throw new Error("classify_document: no tool_use block returned");

  const parsed = ClassificationOutputSchema.safeParse(toolUse.input);
  if (!parsed.success) {
    throw new Error(`classify_document: invalid output — ${parsed.error.message}`);
  }

  return {
    ...parsed.data,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    modelUsed: model,
  };
}
