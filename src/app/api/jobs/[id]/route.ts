import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { getJobStatus } from "@/services/extraction.service";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth();
    const { id } = await params;
    const job = await getJobStatus({ orgId: auth.orgId, userId: auth.userId }, id);
    if (!job) return err("Job not found", 404);

    return ok({
      id: job.id,
      status: job.status,
      errorMessage: job.errorMessage,
      detectedDocType: job.detectedDocType,
      recordId: job.records[0]?.id ?? null,
    });
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    return err("Internal server error", 500);
  }
}
