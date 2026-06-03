import { requireAuth, ApiError } from "@/lib/auth/session";
import { err } from "@/lib/api-helpers";
import { exportRecordsToXlsx } from "@/services/export.service";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const auth = await requireAuth();
    const url = new URL(req.url);
    const p = url.searchParams;

    const buffer = await exportRecordsToXlsx(
      { orgId: auth.orgId, userId: auth.userId },
      {
        status: p.get("status") ?? undefined,
        recordTypeId: p.get("recordTypeId") ?? undefined,
        search: p.get("search") ?? undefined,
      },
    );

    const filename = `docledger-export-${new Date().toISOString().slice(0, 10)}.xlsx`;
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    console.error("[export]", e);
    return err("Internal server error", 500);
  }
}
