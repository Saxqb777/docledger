import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import {
  getRecord,
  updateRecord,
  softDeleteRecord,
  nextReviewRecord,
} from "@/services/records.service";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await params;
    const record = await getRecord({ orgId: auth.orgId, userId: auth.userId }, id);
    return ok(record);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await params;
    const body = await req.json();
    const updated = await updateRecord({ orgId: auth.orgId, userId: auth.userId }, id, body);
    return ok(updated);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    console.error("[record update]", e);
    return err("Internal server error", 500);
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await params;
    await softDeleteRecord({ orgId: auth.orgId, userId: auth.userId }, id);
    return ok({ ok: true });
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
