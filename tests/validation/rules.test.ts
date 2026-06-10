import { describe, it, expect } from "vitest";

// We test the deterministic validation logic directly without importing the full
// service (which depends on Prisma). We extract and re-test the pure rule logic.

interface MockFieldValue {
  field: { name: string; label: string; fieldType: string; isRequired: boolean };
  aiValue: string | null;
  userValue: string | null;
  aiAmount: number | null;
  userAmount: number | null;
  aiCurrency: string | null;
  userCurrency: string | null;
}

interface FlagInput {
  orgId: string;
  recordId: string;
  fieldKey: string | null;
  severity: "info" | "warning" | "error";
  code: string;
  message: string;
  source: "deterministic" | "ai";
}

// Extracted pure logic from validation.service.ts for unit testing
function runDeterministicRules(
  orgId: string,
  recordId: string,
  record: { orgId: string; upload: { fileHash: string }; fieldValues: MockFieldValue[] },
  hasDuplicate: boolean,
): FlagInput[] {
  const flags: FlagInput[] = [];

  if (hasDuplicate) {
    flags.push({
      orgId,
      recordId,
      fieldKey: null,
      severity: "warning",
      code: "duplicate_document",
      message: "A document with the same file hash already exists in this organisation.",
      source: "deterministic",
    });
  }

  const fvs = record.fieldValues;
  const getValue = (name: string) =>
    fvs.find((f) => f.field.name === name || f.field.label.toLowerCase() === name.toLowerCase());

  for (const fv of fvs) {
    if (!fv.field.isRequired) continue;
    const val = fv.userValue ?? fv.aiValue ?? fv.userAmount ?? fv.aiAmount;
    if (val === null || val === undefined || val === "") {
      flags.push({
        orgId,
        recordId,
        fieldKey: fv.field.name,
        severity: "error",
        code: "missing_required_field",
        message: `Required field "${fv.field.label}" has no value.`,
        source: "deterministic",
      });
    }
  }

  for (const fv of fvs) {
    if (fv.field.fieldType !== "date") continue;
    const raw = fv.userValue ?? fv.aiValue;
    if (!raw) continue;
    const d = new Date(raw);
    if (isNaN(d.getTime())) continue;
    const sevenDaysAhead = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    if (d > sevenDaysAhead) {
      flags.push({
        orgId,
        recordId,
        fieldKey: fv.field.name,
        severity: "warning",
        code: "future_date",
        message: `Date field "${fv.field.label}" is set in the future (${raw}).`,
        source: "deterministic",
      });
    }
  }

  const subtotalFv = getValue("subtotal") ?? getValue("sub_total") ?? getValue("net_amount");
  const taxFv = getValue("vat") ?? getValue("tax") ?? getValue("tax_amount") ?? getValue("vat_amount");
  const totalFv = getValue("total") ?? getValue("invoice_total") ?? getValue("total_amount") ?? getValue("grand_total");

  if (subtotalFv && taxFv && totalFv) {
    const subtotal = Number(subtotalFv.userAmount ?? subtotalFv.aiAmount ?? subtotalFv.userValue ?? subtotalFv.aiValue);
    const tax = Number(taxFv.userAmount ?? taxFv.aiAmount ?? taxFv.userValue ?? taxFv.aiValue);
    const total = Number(totalFv.userAmount ?? totalFv.aiAmount ?? totalFv.userValue ?? totalFv.aiValue);

    if (!isNaN(subtotal) && !isNaN(tax) && !isNaN(total) && total !== 0) {
      const expected = subtotal + tax;
      if (Math.abs(expected - total) / Math.abs(total) > 0.05) {
        flags.push({
          orgId,
          recordId,
          fieldKey: null,
          severity: "error",
          code: "arithmetic_mismatch",
          message: `Subtotal (${subtotal}) + Tax (${tax}) = ${expected.toFixed(2)}, but Total is ${total}. Difference exceeds 5%.`,
          source: "deterministic",
        });
      }
    }
  }

  if (subtotalFv && taxFv) {
    const subtotal = Number(subtotalFv.userAmount ?? subtotalFv.aiAmount ?? subtotalFv.userValue ?? subtotalFv.aiValue);
    const tax = Number(taxFv.userAmount ?? taxFv.aiAmount ?? taxFv.userValue ?? taxFv.aiValue);
    if (!isNaN(subtotal) && !isNaN(tax) && subtotal > 0) {
      const vatRate = tax / subtotal;
      if (vatRate > 0.01 && Math.abs(vatRate - 0.05) > 0.01) {
        flags.push({
          orgId,
          recordId,
          fieldKey: taxFv.field.name,
          severity: "warning",
          code: "vat_rate_unusual",
          message: `VAT rate appears to be ${(vatRate * 100).toFixed(1)}%, not the standard UAE 5%.`,
          source: "deterministic",
        });
      }
    }
  }

  return flags;
}

const BASE_RECORD = {
  orgId: "org-1",
  upload: { fileHash: "abc123" },
};

const makeFV = (
  name: string,
  label: string,
  fieldType: string,
  isRequired: boolean,
  values: Partial<Omit<MockFieldValue, "field">>,
): MockFieldValue => ({
  field: { name, label, fieldType, isRequired },
  aiValue: null,
  userValue: null,
  aiAmount: null,
  userAmount: null,
  aiCurrency: null,
  userCurrency: null,
  ...values,
});

describe("Deterministic Validation Rules", () => {
  describe("Duplicate detection", () => {
    it("flags duplicate document", () => {
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: [] }, true);
      const dupFlag = flags.find((f) => f.code === "duplicate_document");
      expect(dupFlag).toBeDefined();
      expect(dupFlag!.severity).toBe("warning");
    });

    it("does not flag unique document", () => {
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: [] }, false);
      expect(flags.find((f) => f.code === "duplicate_document")).toBeUndefined();
    });
  });

  describe("Required field check", () => {
    it("flags missing required field", () => {
      const fvs = [makeFV("vendor_name", "Vendor Name", "text", true, { aiValue: null, userValue: null })];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "missing_required_field")?.fieldKey).toBe("vendor_name");
    });

    it("does not flag required field that has value", () => {
      const fvs = [makeFV("vendor_name", "Vendor Name", "text", true, { aiValue: "Acme Corp" })];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "missing_required_field")).toBeUndefined();
    });

    it("does not flag optional field with no value", () => {
      const fvs = [makeFV("notes", "Notes", "text", false, {})];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "missing_required_field")).toBeUndefined();
    });
  });

  describe("Future date check", () => {
    it("flags date in the far future", () => {
      const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const fvs = [makeFV("invoice_date", "Invoice Date", "date", false, { aiValue: futureDate })];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "future_date")).toBeDefined();
    });

    it("does not flag today's date", () => {
      const today = new Date().toISOString().slice(0, 10);
      const fvs = [makeFV("invoice_date", "Invoice Date", "date", false, { aiValue: today })];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "future_date")).toBeUndefined();
    });

    it("does not flag past dates", () => {
      const fvs = [makeFV("invoice_date", "Invoice Date", "date", false, { aiValue: "2024-01-15" })];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "future_date")).toBeUndefined();
    });
  });

  describe("Arithmetic check", () => {
    it("flags when subtotal + tax != total (>5% diff)", () => {
      const fvs = [
        makeFV("subtotal", "Subtotal", "money", false, { aiAmount: 1000 }),
        makeFV("vat_amount", "VAT Amount", "money", false, { aiAmount: 50 }),
        makeFV("total_amount", "Total Amount", "money", false, { aiAmount: 2000 }), // way off
      ];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "arithmetic_mismatch")).toBeDefined();
    });

    it("passes when subtotal + tax == total within 5%", () => {
      const fvs = [
        makeFV("subtotal", "Subtotal", "money", false, { aiAmount: 1000 }),
        makeFV("vat_amount", "VAT Amount", "money", false, { aiAmount: 50 }),
        makeFV("total_amount", "Total Amount", "money", false, { aiAmount: 1050 }),
      ];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "arithmetic_mismatch")).toBeUndefined();
    });
  });

  describe("UAE VAT rate check", () => {
    it("flags unusual VAT rate (10%)", () => {
      const fvs = [
        makeFV("subtotal", "Subtotal", "money", false, { aiAmount: 1000 }),
        makeFV("vat_amount", "VAT Amount", "money", false, { aiAmount: 100 }), // 10%, not 5%
      ];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "vat_rate_unusual")).toBeDefined();
    });

    it("passes with standard 5% UAE VAT", () => {
      const fvs = [
        makeFV("subtotal", "Subtotal", "money", false, { aiAmount: 1000 }),
        makeFV("vat_amount", "VAT Amount", "money", false, { aiAmount: 50 }), // exactly 5%
      ];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "vat_rate_unusual")).toBeUndefined();
    });

    it("does not flag when VAT rate is near 5% (within tolerance)", () => {
      const fvs = [
        makeFV("subtotal", "Subtotal", "money", false, { aiAmount: 1000 }),
        makeFV("vat_amount", "VAT Amount", "money", false, { aiAmount: 54 }), // 5.4% — within 1%
      ];
      const flags = runDeterministicRules("org-1", "rec-1", { ...BASE_RECORD, fieldValues: fvs }, false);
      expect(flags.find((f) => f.code === "vat_rate_unusual")).toBeUndefined();
    });
  });

  describe("Auto-approve threshold logic", () => {
    it("identifies records where all fields meet threshold", () => {
      const threshold = 0.95;
      const fields = [
        { confidence: 0.98 },
        { confidence: 0.97 },
        { confidence: 0.99 },
      ];
      const allConfident = fields.every((f) => f.confidence >= threshold);
      expect(allConfident).toBe(true);
    });

    it("identifies records where some fields fail threshold", () => {
      const threshold = 0.95;
      const fields = [
        { confidence: 0.98 },
        { confidence: 0.72 }, // below threshold
        { confidence: 0.99 },
      ];
      const allConfident = fields.every((f) => f.confidence >= threshold);
      expect(allConfident).toBe(false);
    });
  });
});
