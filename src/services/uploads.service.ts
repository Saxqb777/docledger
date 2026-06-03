import { randomUUID } from "crypto";
import path from "path";
import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";
import { sha256 } from "@/lib/hash";
import { getStorage } from "@/lib/storage";
import { env, MAX_FILE_SIZE_BYTES } from "@/lib/env";
import { ApiError } from "@/lib/auth/session";

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
]);

function extForMime(mime: string): string {
  const map: Record<string, string> = {
    "application/pdf": "pdf",
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
  };
  return map[mime] ?? "bin";
}

export async function validateAndStoreUpload(
  ctx: TenantContext,
  buffer: Buffer,
  originalName: string,
  claimedMime: string,
): Promise<{ upload: { id: string }; isDuplicate: boolean; existingRecordId?: string }> {
  // 1. Check size cap
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(
      `File is too large (${(buffer.length / 1024 / 1024).toFixed(1)} MB). Maximum is ${env.MAX_FILE_SIZE_MB} MB.`,
      400,
    );
  }

  // 2. Detect true MIME from magic bytes (not extension or claimed type)
  const { fileTypeFromBuffer } = await import("file-type");
  const detected = await fileTypeFromBuffer(buffer);
  const mimeType = detected?.mime ?? claimedMime;

  if (!ALLOWED_MIME.has(mimeType)) {
    throw new ApiError(
      `Unsupported file type: ${mimeType}. Accepted: PDF, PNG, JPEG, WEBP.`,
      400,
    );
  }

  // 3. For PDFs: count pages and enforce the cap
  let pageCount: number | undefined;
  if (mimeType === "application/pdf") {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    pageCount = doc.getPageCount();
    if (pageCount > env.MAX_PDF_PAGES) {
      throw new ApiError(
        `PDF has ${pageCount} pages. Maximum is ${env.MAX_PDF_PAGES} pages per document.`,
        400,
      );
    }
  }

  // 4. Compute content hash
  const fileHash = sha256(buffer);

  // 5. Duplicate detection (same org + same file content)
  const existing = await prisma.upload.findFirst({
    where: { orgId: ctx.orgId, fileHash, deletedAt: null },
    include: { records: { where: { deletedAt: null }, take: 1 } },
  });
  if (existing) {
    return {
      upload: { id: existing.id },
      isDuplicate: true,
      existingRecordId: existing.records[0]?.id,
    };
  }

  // 6. Store file via the StorageProvider (outside web root)
  const storageKey = `${ctx.orgId}/${randomUUID()}.${extForMime(mimeType)}`;
  await getStorage().put(storageKey, buffer, mimeType);

  // 7. Persist Upload row
  const upload = await prisma.upload.create({
    data: {
      orgId: ctx.orgId,
      originalName,
      mimeType,
      fileSize: buffer.length,
      fileHash,
      pageCount: pageCount ?? null,
      storagePath: storageKey,
      storageProvider: "local",
      createdBy: ctx.userId,
    },
  });

  return { upload, isDuplicate: false };
}

export async function getUploadBuffer(
  ctx: TenantContext,
  uploadId: string,
): Promise<{ buffer: Buffer; mimeType: string; originalName: string }> {
  const upload = await prisma.upload.findFirst({
    where: { id: uploadId, orgId: ctx.orgId, deletedAt: null },
  });
  if (!upload) throw new ApiError("Upload not found", 404);
  const buffer = await getStorage().get(upload.storagePath);
  return { buffer, mimeType: upload.mimeType, originalName: upload.originalName };
}
