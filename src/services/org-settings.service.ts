import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";

export const ORG_SETTING_KEYS = {
  AUTO_APPROVE_THRESHOLD: "auto_approve_threshold",
} as const;

export async function getOrgSetting(
  ctx: TenantContext,
  key: string,
): Promise<string | null> {
  const row = await prisma.orgSetting.findUnique({
    where: { orgId_key: { orgId: ctx.orgId, key } },
  });
  return row?.value ?? null;
}

export async function setOrgSetting(
  ctx: TenantContext,
  key: string,
  value: string,
): Promise<void> {
  await prisma.orgSetting.upsert({
    where: { orgId_key: { orgId: ctx.orgId, key } },
    create: { orgId: ctx.orgId, key, value },
    update: { value },
  });
}

export async function getOrgSettings(ctx: TenantContext): Promise<Record<string, string>> {
  const rows = await prisma.orgSetting.findMany({ where: { orgId: ctx.orgId } });
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function getAutoApproveThreshold(ctx: TenantContext): Promise<number> {
  const raw = await getOrgSetting(ctx, ORG_SETTING_KEYS.AUTO_APPROVE_THRESHOLD);
  const parsed = raw !== null ? parseFloat(raw) : NaN;
  return isNaN(parsed) ? 0.95 : parsed;
}
