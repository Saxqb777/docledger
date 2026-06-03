import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";
import { ApiError } from "@/lib/auth/session";

export interface RecordListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  recordTypeId?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export async function listRecords(ctx: TenantContext, params: RecordListParams = {}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20));
  const skip = (page - 1) * pageSize;
  const sortBy = params.sortBy ?? "createdAt";
  const sortOrder = params.sortOrder ?? "desc";

  const allowedSort = ["createdAt", "updatedAt", "title", "status"];
  const orderField = allowedSort.includes(sortBy) ? sortBy : "createdAt";

  const where = {
    orgId: ctx.orgId,
    deletedAt: null as null,
    ...(params.status ? { status: params.status as "draft" | "review" | "confirmed" } : {}),
    ...(params.recordTypeId ? { recordTypeId: params.recordTypeId } : {}),
    ...(params.search
      ? {
          OR: [
            { title: { contains: params.search, mode: "insensitive" as const } },
            { recordType: { name: { contains: params.search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  };

  const [records, total] = await Promise.all([
    prisma.record.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { [orderField]: sortOrder },
      include: {
        recordType: { select: { id: true, name: true } },
        upload: { select: { id: true, originalName: true, mimeType: true, pageCount: true } },
        fieldValues: {
          include: { field: { select: { label: true, fieldType: true, displayOrder: true } } },
          orderBy: { field: { displayOrder: "asc" } },
          take: 6,
        },
      },
    }),
    prisma.record.count({ where }),
  ]);

  return { records, total, page, pageSize };
}

export async function getRecord(ctx: TenantContext, recordId: string) {
  const record = await prisma.record.findFirst({
    where: { id: recordId, orgId: ctx.orgId, deletedAt: null },
    include: {
      recordType: { select: { id: true, name: true, version: true } },
      upload: {
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          fileSize: true,
          pageCount: true,
        },
      },
      fieldValues: {
        where: { field: { deletedAt: null } },
        include: {
          field: {
            select: {
              id: true,
              name: true,
              label: true,
              fieldType: true,
              displayOrder: true,
              isRequired: true,
            },
          },
        },
        orderBy: { field: { displayOrder: "asc" } },
      },
    },
  });
  if (!record) throw new ApiError("Record not found", 404);
  return record;
}

export interface FieldValueUpdate {
  fieldValueId: string;
  userValue?: string | null;
  userAmount?: number | null;
  userCurrency?: string | null;
}

export async function updateRecord(
  ctx: TenantContext,
  recordId: string,
  data: {
    status?: "draft" | "review" | "confirmed";
    title?: string;
    fieldValues?: FieldValueUpdate[];
    // Adding a completely new field inline from the review screen
    newFields?: {
      label: string;
      fieldType: string;
      userValue?: string | null;
      userAmount?: number | null;
      userCurrency?: string | null;
    }[];
  },
) {
  const record = await prisma.record.findFirst({
    where: { id: recordId, orgId: ctx.orgId, deletedAt: null },
  });
  if (!record) throw new ApiError("Record not found", 404);

  // Update field values
  if (data.fieldValues?.length) {
    for (const fv of data.fieldValues) {
      // Verify the field value belongs to this record
      const existing = await prisma.fieldValue.findFirst({
        where: { id: fv.fieldValueId, recordId, orgId: ctx.orgId },
      });
      if (!existing) continue;

      const isMoney = fv.userAmount !== undefined || fv.userCurrency !== undefined;
      await prisma.fieldValue.update({
        where: { id: fv.fieldValueId },
        data: {
          userValue: !isMoney ? fv.userValue : undefined,
          userAmount: isMoney ? fv.userAmount : undefined,
          userCurrency: isMoney ? fv.userCurrency : undefined,
          wasEdited: true,
          updatedBy: ctx.userId,
        },
      });
    }
  }

  // Add new ad-hoc fields created on the review screen
  if (data.newFields?.length) {
    const existing = await prisma.field.findMany({
      where: {
        orgId: ctx.orgId,
        recordTypeId: record.recordTypeId,
        recordTypeVersion: record.recordTypeVersion,
        deletedAt: null,
      },
      orderBy: { displayOrder: "desc" },
      take: 1,
    });
    let nextOrder = (existing[0]?.displayOrder ?? -1) + 1;

    for (const nf of data.newFields) {
      const key = nf.label.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
      const field = await prisma.field.create({
        data: {
          orgId: ctx.orgId,
          recordTypeId: record.recordTypeId,
          recordTypeVersion: record.recordTypeVersion,
          name: key,
          label: nf.label,
          fieldType: nf.fieldType as "text" | "number" | "money" | "date" | "boolean" | "array",
          displayOrder: nextOrder++,
          createdBy: ctx.userId,
        },
      });
      await prisma.fieldValue.create({
        data: {
          orgId: ctx.orgId,
          recordId,
          fieldId: field.id,
          userValue: nf.userValue ?? null,
          userAmount: nf.userAmount ?? null,
          userCurrency: nf.userCurrency ?? null,
          wasEdited: true,
          createdBy: ctx.userId,
        },
      });
    }
  }

  // Update the record itself
  const updated = await prisma.record.update({
    where: { id: recordId },
    data: {
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.title !== undefined ? { title: data.title } : {}),
      updatedBy: ctx.userId,
    },
  });

  return updated;
}

export async function softDeleteRecord(ctx: TenantContext, recordId: string) {
  const record = await prisma.record.findFirst({
    where: { id: recordId, orgId: ctx.orgId, deletedAt: null },
  });
  if (!record) throw new ApiError("Record not found", 404);
  await prisma.record.update({
    where: { id: recordId },
    data: { deletedAt: new Date(), updatedBy: ctx.userId },
  });
}

// Return the next pending review record after the given one (for Save & Next)
export async function nextReviewRecord(ctx: TenantContext, afterRecordId: string) {
  const current = await prisma.record.findFirst({
    where: { id: afterRecordId, orgId: ctx.orgId },
  });
  if (!current) return null;
  return prisma.record.findFirst({
    where: {
      orgId: ctx.orgId,
      status: "review",
      deletedAt: null,
      id: { not: afterRecordId },
      createdAt: { lte: current.createdAt },
    },
    orderBy: { createdAt: "desc" },
    select: { id: true, extractionJobId: true },
  });
}
