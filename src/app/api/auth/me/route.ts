import { requireAuth } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { ApiError } from "@/lib/auth/session";

export async function GET() {
  try {
    const auth = await requireAuth();
    return ok(auth);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
