import ExcelJS from "exceljs";
import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";

export async function exportRecordsToXlsx(
  ctx: TenantContext,
  params: { status?: string; recordTypeId?: string; search?: string },
): Promise<Buffer> {
  const where = {
    orgId: ctx.orgId,
    deletedAt: null as null,
    ...(params.status ? { status: params.status as "draft" | "review" | "confirmed" } : {}),
    ...(params.recordTypeId ? { recordTypeId: params.recordTypeId } : {}),
    ...(params.search
      ? { title: { contains: params.search, mode: "insensitive" as const } }
      : {}),
  };

  const records = await prisma.record.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      recordType: { select: { name: true } },
      upload: { select: { originalName: true } },
      fieldValues: {
        where: { field: { deletedAt: null } },
        include: { field: { select: { label: true, fieldType: true, displayOrder: true } } },
        orderBy: { field: { displayOrder: "asc" } },
      },
    },
  });

  // Collect all unique field labels across all records (in stable display order)
  const fieldLabelSet = new Map<string, string>(); // label → fieldType
  for (const r of records) {
    for (const fv of r.fieldValues) {
      if (!fieldLabelSet.has(fv.field.label)) {
        fieldLabelSet.set(fv.field.label, fv.field.fieldType);
      }
    }
  }
  const fieldLabels = Array.from(fieldLabelSet.keys());

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "DocLedger";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Records");

  // Metadata columns + dynamic field columns
  sheet.columns = [
    { header: "ID", key: "id", width: 38 },
    { header: "Title", key: "title", width: 36 },
    { header: "Document Type", key: "docType", width: 20 },
    { header: "Status", key: "status", width: 12 },
    { header: "Original File", key: "file", width: 30 },
    ...fieldLabels.map((label) => ({
      header: label,
      key: `field_${label}`,
      width: 22,
    })),
    { header: "Created At", key: "createdAt", width: 22 },
  ] as ExcelJS.Column[];

  // Freeze header row + bold it
  sheet.views = [{ state: "frozen", xSplit: 0, ySplit: 1 }];
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE0F2FE" }, // accent-100 tint
  };

  // Data rows
  for (const record of records) {
    const row: Record<string, unknown> = {
      id: record.id,
      title: record.title,
      docType: record.recordType.name,
      status: record.status,
      file: record.upload.originalName,
      createdAt: record.createdAt.toISOString(),
    };

    for (const fv of record.fieldValues) {
      const colKey = `field_${fv.field.label}`;
      const isMoney = fv.field.fieldType === "money";
      const amount = fv.userAmount ?? fv.aiAmount;
      const currency = fv.userCurrency ?? fv.aiCurrency;
      const value = fv.userValue ?? fv.aiValue;

      if (isMoney && amount != null) {
        row[colKey] = `${Number(amount).toFixed(2)} ${currency ?? "AED"}`;
      } else {
        row[colKey] = value ?? "";
      }
    }

    sheet.addRow(row);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
