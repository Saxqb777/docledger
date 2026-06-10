import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { getRecordType, activateRecordType } from "@/services/record-types.service";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await params;
    const rt = await getRecordType({ orgId: auth.orgId, userId: auth.userId }, id);
    if (!rt) return err("Not found", 404);
    return ok(rt);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await params;
    const body = await req.json();

    if (body?.status === "active") {
      await activateRecordType({ orgId: auth.orgId, userId: auth.userId }, id);
    }

    return ok({ ok: true });
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
