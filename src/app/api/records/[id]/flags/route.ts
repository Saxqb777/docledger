import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { getRecordFlags, resolveFlag } from "@/services/validation.service";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await params;
    const flags = await getRecordFlags({ orgId: auth.orgId, userId: auth.userId }, id);
    return ok(flags);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    await params; // record id not needed for resolve — flagId in body
    const body = await req.json();
    const flagId = body?.flagId as string | undefined;
    if (!flagId) return err("flagId required", 400);
    await resolveFlag({ orgId: auth.orgId, userId: auth.userId }, flagId);
    return ok({ ok: true });
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
