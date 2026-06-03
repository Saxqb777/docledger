import { requireAuth, ApiError } from "@/lib/auth/session";
import { err } from "@/lib/api-helpers";
import { getUploadBuffer } from "@/services/uploads.service";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await params;
    const { buffer, mimeType, originalName } = await getUploadBuffer(
      { orgId: auth.orgId, userId: auth.userId },
      id,
    );

    const safeName = encodeURIComponent(originalName);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `inline; filename*=UTF-8''${safeName}`,
        "Content-Length": String(buffer.length),
        // Prevent browsers from caching the file beyond the session
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    console.error("[file-serve]", e);
    return err("Internal server error", 500);
  }
}
