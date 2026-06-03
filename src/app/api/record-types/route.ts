import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { listRecordTypes } from "@/services/record-types.service";

export async function GET() {
  try {
    const auth = await requireAuth();
    const types = await listRecordTypes({ orgId: auth.orgId, userId: auth.userId });
    return ok(types);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
