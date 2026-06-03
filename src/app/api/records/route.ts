import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { listRecords } from "@/services/records.service";

export async function GET(req: Request) {
  try {
    const auth = await requireAuth();
    const url = new URL(req.url);
    const p = url.searchParams;

    const result = await listRecords(
      { orgId: auth.orgId, userId: auth.userId },
      {
        page: Number(p.get("page") ?? 1),
        pageSize: Number(p.get("pageSize") ?? 20),
        search: p.get("search") ?? undefined,
        status: p.get("status") ?? undefined,
        recordTypeId: p.get("recordTypeId") ?? undefined,
        sortBy: p.get("sortBy") ?? undefined,
        sortOrder: (p.get("sortOrder") as "asc" | "desc") ?? "desc",
      },
    );

    return ok(result);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
