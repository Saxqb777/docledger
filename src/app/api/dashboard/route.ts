import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { getDashboardStats } from "@/services/records.service";

export const runtime = "nodejs";

export async function GET() {
  try {
    const auth = await requireAuth();
    const stats = await getDashboardStats({ orgId: auth.orgId, userId: auth.userId });
    return ok(stats);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
