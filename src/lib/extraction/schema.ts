import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

// The canonical output contract for the propose_record_schema tool.
// Zod schema and the JSON Schema sent to Anthropic are both derived from here
// so they can never drift apart.

export const ExtractionFieldSchema = z.object({
  key: z.string().min(1).describe("Snake_case machine key, e.g. vendor_name"),
  label: z.string().min(1).describe("Human-readable label, e.g. Vendor Name"),
  field_type: z.enum(["text", "number", "money", "date", "boolean", "array"]),
  // For money fields: use amount + currency (ISO 4217). Default currency: AED.
  amount: z.number().nullable().optional(),
  currency: z.string().length(3).toUpperCase().nullable().optional(),
  // For all other field types: use value as a string.
  value: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1),
});

export const ExtractionOutputSchema = z.object({
  doc_type: z.string().min(1).describe("Detected document type, e.g. Invoice"),
  title: z.string().min(1).describe("Descriptive title for this record"),
  fields: z.array(ExtractionFieldSchema).min(1),
});

export type ExtractionOutput = z.infer<typeof ExtractionOutputSchema>;
export type ExtractionField = z.infer<typeof ExtractionFieldSchema>;

// JSON Schema used as the Anthropic tool's input_schema.
// Derived from the same Zod schema — single source of truth.
// Drop the `name` option — it wraps the schema inside `definitions`, making
// `properties` undefined at the top level and breaking the Anthropic tool call.
export const extractionJsonSchema = zodToJsonSchema(ExtractionOutputSchema, {
  $refStrategy: "none",
}) as { properties?: unknown; required?: unknown };
