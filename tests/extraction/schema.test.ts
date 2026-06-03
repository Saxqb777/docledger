import { describe, it, expect } from "vitest";
import { ExtractionOutputSchema, ExtractionFieldSchema } from "../../src/lib/extraction/schema";

describe("ExtractionOutputSchema", () => {
  it("accepts a well-formed invoice extraction", () => {
    const result = ExtractionOutputSchema.safeParse({
      doc_type: "Invoice",
      title: "Invoice INV-001 from Acme Corp",
      fields: [
        { key: "vendor_name", label: "Vendor Name", field_type: "text", value: "Acme Corp", confidence: 0.98 },
        { key: "invoice_date", label: "Invoice Date", field_type: "date", value: "2024-11-15", confidence: 0.95 },
        { key: "total_amount", label: "Total Amount", field_type: "money", amount: 41575.0, currency: "AED", confidence: 0.97 },
        { key: "vat_amount", label: "VAT Amount", field_type: "money", amount: 2075.0, currency: "AED", confidence: 0.95 },
        { key: "payment_terms", label: "Payment Terms", field_type: "text", value: "Net 30", confidence: 0.85 },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects missing doc_type", () => {
    const result = ExtractionOutputSchema.safeParse({
      title: "Some document",
      fields: [{ key: "foo", label: "Foo", field_type: "text", value: "bar", confidence: 0.9 }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty fields array", () => {
    const result = ExtractionOutputSchema.safeParse({
      doc_type: "Invoice",
      title: "Empty invoice",
      fields: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid field_type", () => {
    const result = ExtractionFieldSchema.safeParse({
      key: "foo",
      label: "Foo",
      field_type: "banana", // not in enum
      value: "bar",
      confidence: 0.9,
    });
    expect(result.success).toBe(false);
  });

  it("rejects confidence outside [0, 1]", () => {
    const result = ExtractionFieldSchema.safeParse({
      key: "foo",
      label: "Foo",
      field_type: "text",
      value: "bar",
      confidence: 1.5,
    });
    expect(result.success).toBe(false);
  });

  it("rejects currency that is not 3 characters", () => {
    const result = ExtractionFieldSchema.safeParse({
      key: "total",
      label: "Total",
      field_type: "money",
      amount: 1000,
      currency: "US", // should be 3 chars
      confidence: 0.9,
    });
    expect(result.success).toBe(false);
  });

  it("accepts money field without value (amount+currency instead)", () => {
    const result = ExtractionFieldSchema.safeParse({
      key: "total",
      label: "Total",
      field_type: "money",
      amount: 41575.0,
      currency: "AED",
      confidence: 0.97,
    });
    expect(result.success).toBe(true);
  });

  it("coerces currency to uppercase", () => {
    const result = ExtractionFieldSchema.safeParse({
      key: "total",
      label: "Total",
      field_type: "money",
      amount: 1000,
      currency: "aed",
      confidence: 0.9,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.currency).toBe("AED");
    }
  });
});

describe("ExtractionOutputSchema — repair scenarios", () => {
  it("rejects null confidence (must be a number)", () => {
    const result = ExtractionFieldSchema.safeParse({
      key: "foo",
      label: "Foo",
      field_type: "text",
      value: "bar",
      confidence: null,
    });
    expect(result.success).toBe(false);
  });

  it("accepts boolean field_type", () => {
    const result = ExtractionFieldSchema.safeParse({
      key: "is_paid",
      label: "Is Paid",
      field_type: "boolean",
      value: "true",
      confidence: 0.8,
    });
    expect(result.success).toBe(true);
  });

  it("accepts array field_type for line items", () => {
    const result = ExtractionFieldSchema.safeParse({
      key: "line_items",
      label: "Line Items",
      field_type: "array",
      value: JSON.stringify([{ description: "Widget", qty: 2, unit_price: 50 }]),
      confidence: 0.75,
    });
    expect(result.success).toBe(true);
  });
});
