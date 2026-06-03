import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";
import { extractDocument } from "@/lib/extraction/client";
import { estimateCost } from "@/lib/extraction/pricing";
import type { ExtractionField } from "@/lib/extraction/schema";
import { getStorage } from "@/lib/storage";
import { findOrCreateRecordType } from "./record-types.service";

export async function createExtractionJob(
  ctx: TenantContext,
  uploadId: string,
): Promise<string> {
  const job = await prisma.extractionJob.create({
    data: {
      orgId: ctx.orgId,
      uploadId,
      status: "queued",
      createdBy: ctx.userId,
    },
  });
  return job.id;
}

// Runs the full extraction pipeline. This is intentionally called WITHOUT
// await from the POST /api/uploads handler so it survives a tab close.
// State lives in extraction_jobs.status — the review page polls it.
export async function runExtraction(
  ctx: TenantContext,
  jobId: string,
): Promise<void> {
  // Mark as processing
  await prisma.extractionJob.update({
    where: { id: jobId },
    data: { status: "processing", startedAt: new Date(), attempts: { increment: 1 } },
  });

  try {
    // Load the upload
    const job = await prisma.extractionJob.findUniqueOrThrow({
      where: { id: jobId },
      include: { upload: true },
    });

    // Read file from storage
    const buffer = await getStorage().get(job.upload.storagePath);

    // Call Claude
    const result = await extractDocument(buffer, job.upload.mimeType);

    // Find or create the RecordType for the detected doc type
    const recordType = await findOrCreateRecordType(ctx, result.output.doc_type);

    // Persist Field definitions (one per extracted key, for this record type version)
    const fieldDefs = await upsertFields(ctx, recordType, result.output.fields);

    // Create the Record
    const record = await prisma.record.create({
      data: {
        orgId: ctx.orgId,
        uploadId: job.uploadId,
        recordTypeId: recordType.id,
        recordTypeVersion: recordType.version,
        extractionJobId: jobId,
        title: result.output.title,
        status: "review",
        createdBy: ctx.userId,
      },
    });

    // Create FieldValues (ai_value populated; user_value left null)
    for (const field of result.output.fields) {
      const fieldDef = fieldDefs.find((f) => f.name === field.key);
      if (!fieldDef) continue;

      const isMoney = field.field_type === "money";
      await prisma.fieldValue.create({
        data: {
          orgId: ctx.orgId,
          recordId: record.id,
          fieldId: fieldDef.id,
          aiAmount: isMoney && field.amount != null ? field.amount : null,
          aiCurrency: isMoney ? (field.currency ?? "AED") : null,
          aiValue: !isMoney ? (field.value ?? null) : null,
          confidenceScore: field.confidence,
          createdBy: ctx.userId,
        },
      });
    }

    // Store raw extraction + token counts
    const { costUsd, costAed } = estimateCost(
      result.modelUsed,
      result.inputTokens,
      result.outputTokens,
    );

    await prisma.extractionJob.update({
      where: { id: jobId },
      data: {
        status: "done",
        completedAt: new Date(),
        modelUsed: result.modelUsed,
        detectedDocType: result.output.doc_type,
        rawExtraction: result.rawInput as object,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
      },
    });

    // Write usage event (Phase 6 billing reads this table)
    await prisma.usageEvent.create({
      data: {
        orgId: ctx.orgId,
        extractionJobId: jobId,
        modelUsed: result.modelUsed,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        costUsd,
        costAed,
        createdBy: ctx.userId,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await prisma.extractionJob.update({
      where: { id: jobId },
      data: {
        status: "failed",
        completedAt: new Date(),
        errorMessage: message,
      },
    });
  }
}

async function upsertFields(
  ctx: TenantContext,
  recordType: { id: string; version: number },
  fields: ExtractionField[],
) {
  const results = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const existing = await prisma.field.findFirst({
      where: {
        orgId: ctx.orgId,
        recordTypeId: recordType.id,
        recordTypeVersion: recordType.version,
        name: f.key,
        deletedAt: null,
      },
    });
    if (existing) {
      results.push(existing);
      continue;
    }
    const created = await prisma.field.create({
      data: {
        orgId: ctx.orgId,
        recordTypeId: recordType.id,
        recordTypeVersion: recordType.version,
        name: f.key,
        label: f.label,
        fieldType: f.field_type,
        displayOrder: i,
        createdBy: ctx.userId,
      },
    });
    results.push(created);
  }
  return results;
}

export async function getJobStatus(ctx: TenantContext, jobId: string) {
  const job = await prisma.extractionJob.findFirst({
    where: { id: jobId, orgId: ctx.orgId },
    include: {
      records: {
        where: { deletedAt: null },
        select: { id: true },
        take: 1,
      },
    },
  });
  return job;
}
