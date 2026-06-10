import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { getOrgSettings, setOrgSetting } from "@/services/org-settings.service";

export const runtime = "nodejs";

export async function GET() {
  try {
    const auth = await requireAuth();
    const settings = await getOrgSettings({ orgId: auth.orgId, userId: auth.userId });
    return ok(settings);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireAuth();
    const body = await req.json();
    if (typeof body !== "object" || body === null) return err("Invalid body", 400);

    for (const [key, value] of Object.entries(body)) {
      if (typeof value !== "string") continue;
      await setOrgSetting({ orgId: auth.orgId, userId: auth.userId }, key, value);
    }
    return ok({ ok: true });
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
