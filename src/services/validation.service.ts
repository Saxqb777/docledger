import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";
import { runAiValidation, type FieldForValidation } from "@/lib/extraction/validate-ai";
import { estimateCost } from "@/lib/extraction/pricing";

interface FlagInput {
  orgId: string;
  recordId: string;
  fieldKey: string | null;
  severity: "info" | "warning" | "error";
  code: string;
  message: string;
  source: "deterministic" | "ai";
}

async function writeFlags(flags: FlagInput[]) {
  if (flags.length === 0) return;
  await prisma.recordFlag.createMany({ data: flags, skipDuplicates: true });
}

// Layer A: deterministic validation rules (free, no model call).
function runDeterministicRules(
  orgId: string,
  recordId: string,
  record: {
    orgId: string;
    upload: { fileHash: string };
    fieldValues: {
      field: { name: string; label: string; fieldType: string; isRequired: boolean };
      aiValue: string | null;
      userValue: string | null;
      aiAmount: unknown | null;
      userAmount: unknown | null;
      aiCurrency: string | null;
      userCurrency: string | null;
    }[];
  },
  hasDuplicate: boolean,
): FlagInput[] {
  const flags: FlagInput[] = [];

  // Rule 1: duplicate document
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

  // Rule 2: required fields missing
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

  // Rule 3: date sanity — no date in the future (more than 7 days ahead)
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

  // Rule 4: arithmetic check — subtotal + tax ≈ total (0.05 tolerance)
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

  // Rule 5: UAE VAT check — if tax / subtotal ≈ 5% (±1%)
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

export async function validateRecord(
  ctx: TenantContext,
  recordId: string,
  jobId: string,
): Promise<void> {
  // Load the record with all field values and upload
  const record = await prisma.record.findFirst({
    where: { id: recordId, orgId: ctx.orgId, deletedAt: null },
    include: {
      upload: { select: { fileHash: true } },
      fieldValues: {
        where: { field: { deletedAt: null } },
        include: {
          field: {
            select: { name: true, label: true, fieldType: true, isRequired: true },
          },
        },
      },
    },
  });

  if (!record) return;

  // Check for duplicate upload (same file hash, different record, same org)
  const dupCount = await prisma.upload.count({
    where: {
      orgId: ctx.orgId,
      fileHash: record.upload.fileHash,
      deletedAt: null,
      records: { some: { id: { not: recordId }, deletedAt: null } },
    },
  });

  // Run deterministic rules
  const deterministicFlags = runDeterministicRules(ctx.orgId, recordId, record, dupCount > 0);
  await writeFlags(deterministicFlags);

  // Run AI validation pass
  const fieldsForAi: FieldForValidation[] = record.fieldValues.map((fv) => ({
    key: fv.field.name,
    label: fv.field.label,
    fieldType: fv.field.fieldType,
    aiValue: fv.aiValue,
    userValue: fv.userValue,
    aiAmount: fv.aiAmount !== null ? Number(fv.aiAmount) : null,
    userAmount: fv.userAmount !== null ? Number(fv.userAmount) : null,
    aiCurrency: fv.aiCurrency,
    userCurrency: fv.userCurrency,
  }));

  try {
    const aiResult = await runAiValidation(fieldsForAi);

    const aiFlags: FlagInput[] = aiResult.flags.map((f) => ({
      orgId: ctx.orgId,
      recordId,
      fieldKey: f.field_key,
      severity: f.severity,
      code: f.code,
      message: f.message,
      source: "ai" as const,
    }));
    await writeFlags(aiFlags);

    // Log AI validation usage
    const { costUsd, costAed } = estimateCost(
      aiResult.modelUsed,
      aiResult.inputTokens,
      aiResult.outputTokens,
    );
    await prisma.usageEvent.create({
      data: {
        orgId: ctx.orgId,
        extractionJobId: jobId,
        eventType: "validation",
        modelUsed: aiResult.modelUsed,
        inputTokens: aiResult.inputTokens,
        outputTokens: aiResult.outputTokens,
        costUsd,
        costAed,
        createdBy: ctx.userId,
      },
    });
  } catch (err) {
    // AI validation is best-effort; don't fail the entire pipeline
    console.error("[validation] AI pass failed:", err);
  }
}

export async function resolveFlag(ctx: TenantContext, flagId: string): Promise<void> {
  await prisma.recordFlag.updateMany({
    where: { id: flagId, orgId: ctx.orgId },
    data: { resolvedAt: new Date() },
  });
}

export async function getRecordFlags(ctx: TenantContext, recordId: string) {
  return prisma.recordFlag.findMany({
    where: { recordId, orgId: ctx.orgId },
    orderBy: [{ severity: "asc" }, { createdAt: "asc" }],
  });
}
