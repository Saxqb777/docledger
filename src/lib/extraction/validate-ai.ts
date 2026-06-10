import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { env } from "@/lib/env";

const anthropic = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

const FLAG_TOOL = "flag_anomalies";

const AiFlagSchema = z.object({
  field_key: z.string().nullable().describe("Field key the flag relates to, or null for record-level"),
  severity: z.enum(["info", "warning", "error"]),
  code: z.string().describe("Short machine code, e.g. suspicious_amount"),
  message: z.string().describe("Human-readable explanation"),
});

const AiValidationOutputSchema = z.object({
  flags: z.array(AiFlagSchema).max(5).describe("Up to 5 anomaly flags found"),
});

export type AiFlag = z.infer<typeof AiFlagSchema>;
export type AiValidationOutput = z.infer<typeof AiValidationOutputSchema>;

const flagJsonSchema = zodToJsonSchema(AiValidationOutputSchema, {
  name: FLAG_TOOL,
  $refStrategy: "none",
}) as { properties?: unknown; required?: unknown };

export interface FieldForValidation {
  key: string;
  label: string;
  fieldType: string;
  aiValue?: string | null;
  userValue?: string | null;
  aiAmount?: number | null;
  userAmount?: number | null;
  aiCurrency?: string | null;
  userCurrency?: string | null;
  confidenceScore?: number | null;
}

export async function runAiValidation(
  fields: FieldForValidation[],
): Promise<AiValidationOutput & { inputTokens: number; outputTokens: number; modelUsed: string }> {
  const model = env.EXTRACTION_MODEL;

  const fieldSummary = fields
    .map((f) => {
      const val =
        f.fieldType === "money"
          ? `${f.userAmount ?? f.aiAmount ?? "?"} ${f.userCurrency ?? f.aiCurrency ?? "AED"}`
          : (f.userValue ?? f.aiValue ?? "(empty)");
      return `  - ${f.key} (${f.fieldType}): ${val}${f.confidenceScore != null ? ` [confidence=${f.confidenceScore.toFixed(2)}]` : ""}`;
    })
    .join("\n");

  const systemPrompt = `You are a financial document validator. Review the following extracted field values and flag up to 5 anomalies.
Look for: suspicious amounts, inconsistent dates, unusual patterns, missing critical fields, formatting errors.
Return flags via the flag_anomalies tool. If everything looks correct, return an empty flags array.`;

  const tool: Anthropic.Tool = {
    name: FLAG_TOOL,
    description: "Flag anomalies found in the extracted document fields.",
    input_schema: {
      type: "object",
      properties: (flagJsonSchema.properties ?? {}) as Record<string, unknown>,
      required: (flagJsonSchema.required ?? []) as string[],
    },
  };

  const response = await anthropic.messages.create({
    model,
    max_tokens: 1024,
    system: systemPrompt,
    tools: [tool],
    tool_choice: { type: "tool", name: FLAG_TOOL },
    messages: [
      {
        role: "user",
        content: `Review these extracted fields for anomalies:\n\n${fieldSummary}`,
      },
    ],
  });

  const toolUse = response.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
  );
  if (!toolUse) throw new Error("flag_anomalies: no tool_use block returned");

  const parsed = AiValidationOutputSchema.safeParse(toolUse.input);
  if (!parsed.success) {
    throw new Error(`flag_anomalies: invalid output — ${parsed.error.message}`);
  }

  return {
    ...parsed.data,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    modelUsed: model,
  };
}
