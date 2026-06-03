import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";

// Find an active record type by name (case-insensitive) or create one.
// Used by the extraction service to map AI-detected doc_type to a RecordType.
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
      version: 1,
      createdBy: ctx.userId,
    },
  });
  return { id: created.id, version: created.version };
}

export async function listRecordTypes(ctx: TenantContext) {
  return prisma.recordType.findMany({
    where: { orgId: ctx.orgId, isActive: true, deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, version: true },
  });
}
