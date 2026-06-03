import { requireAuth, ApiError } from "@/lib/auth/session";
import { err, ok } from "@/lib/api-helpers";
import { validateAndStoreUpload } from "@/services/uploads.service";
import { createExtractionJob, runExtraction } from "@/services/extraction.service";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const auth = await requireAuth();
    const ctx = { orgId: auth.orgId, userId: auth.userId };

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) return err("No file provided", 400);

    const buffer = Buffer.from(await file.arrayBuffer());

    const { upload, isDuplicate, existingRecordId } = await validateAndStoreUpload(
      ctx,
      buffer,
      file.name,
      file.type,
    );

    if (isDuplicate) {
      return ok({ isDuplicate: true, existingRecordId, uploadId: upload.id });
    }

    // Create extraction job and kick it off WITHOUT awaiting —
    // the job survives a tab close; the review page polls status.
    const jobId = await createExtractionJob(ctx, upload.id);

    // Fire-and-forget: detached from this HTTP request
    void runExtraction(ctx, jobId).catch((e) =>
      console.error(`[extraction] job ${jobId} unhandled error:`, e),
    );

    return ok({ jobId, uploadId: upload.id, isDuplicate: false }, 201);
  } catch (e) {
    if (e instanceof ApiError) return err(e.message, e.status);
    console.error("[upload]", e);
    return err("Internal server error", 500);
  }
}
