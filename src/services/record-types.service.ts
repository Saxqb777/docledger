import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";

// Find an active record type by name (case-insensitive) or create one.
export async function findOrCreateRecordType(
  ctx: TenantContext,
  name: string,
): Promise<{ id: string; version: number }> {
  const normalised = name.trim();
  const existing = await prisma.recordType.findFirst({
    where: {
      orgId: ctx.orgId,
      name: { equals: normalised, mode: "insensitive" },
      isActive: true,
      deletedAt: null,
    },
  });
  if (existing) return { id: existing.id, version: existing.version };

  const created = await prisma.recordType.create({
    data: {
      orgId: ctx.orgId,
      name: normalised,
      status: "active",
      version: 1,
      createdBy: ctx.userId,
    },
  });
  return { id: created.id, version: created.version };
}

// Create a draft record type when classification confidence is low.
export async function findOrCreateDraftRecordType(
  ctx: TenantContext,
  name: string,
): Promise<{ id: string; version: number }> {
  const normalised = name.trim();
  // Check for any existing type (active or draft) with this name
  const existing = await prisma.recordType.findFirst({
    where: {
      orgId: ctx.orgId,
      name: { equals: normalised, mode: "insensitive" },
      deletedAt: null,
    },
  });
  if (existing) return { id: existing.id, version: existing.version };

  const created = await prisma.recordType.create({
    data: {
      orgId: ctx.orgId,
      name: normalised,
      status: "draft",
      version: 1,
      createdBy: ctx.userId,
    },
  });
  return { id: created.id, version: created.version };
}

export async function listRecordTypes(ctx: TenantContext) {
  return prisma.recordType.findMany({
    where: { orgId: ctx.orgId, isActive: true, deletedAt: null },
    orderBy: [{ status: "asc" }, { name: "asc" }],
    select: { id: true, name: true, version: true, status: true },
  });
}

export async function getRecordType(ctx: TenantContext, id: string) {
  return prisma.recordType.findFirst({
    where: { id, orgId: ctx.orgId, deletedAt: null },
    include: {
      fields: {
        where: { deletedAt: null },
        orderBy: { displayOrder: "asc" },
        select: { id: true, name: true, label: true, fieldType: true, isRequired: true, displayOrder: true },
      },
      _count: { select: { records: { where: { deletedAt: null } } } },
    },
  });
}

export async function activateRecordType(ctx: TenantContext, id: string) {
  return prisma.recordType.updateMany({
    where: { id, orgId: ctx.orgId, deletedAt: null },
    data: { status: "active", isActive: true, updatedBy: ctx.userId },
  });
}
