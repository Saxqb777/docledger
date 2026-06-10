import { prisma } from "@/lib/db/client";
import type { TenantContext } from "@/lib/db/tenant";
import { extractDocument } from "@/lib/extraction/client";
import { classifyDocument } from "@/lib/extraction/classify";
import { estimateCost } from "@/lib/extraction/pricing";
import type { ExtractionField } from "@/lib/extraction/schema";
import { getStorage } from "@/lib/storage";
import { findOrCreateRecordType, findOrCreateDraftRecordType } from "./record-types.service";
import { validateRecord } from "./validation.service";
import { getAutoApproveThreshold } from "./org-settings.service";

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

// Runs the full pipeline: classify → extract → validate → auto-approve.
// Called WITHOUT await from POST /api/uploads so it survives a tab close.
// State lives in extraction_jobs.status — the review page polls it.
export async function runExtraction(
  ctx: TenantContext,
  jobId: string,
): Promise<void> {
  await prisma.extractionJob.update({
    where: { id: jobId },
    data: { status: "processing", startedAt: new Date(), attempts: { increment: 1 } },
  });

  try {
    const job = await prisma.extractionJob.findUniqueOrThrow({
      where: { id: jobId },
      include: { upload: true },
    });

    const buffer = await getStorage().get(job.upload.storagePath);

    // Step 1: Classify document to pick or create a record type
    const existingTypes = await prisma.recordType.findMany({
      where: { orgId: ctx.orgId, deletedAt: null, isActive: true },
      select: { id: true, name: true },
    });

    let classifiedTypeId: string | null = null;
    let classificationLogged = false;
    try {
      const classification = await classifyDocument({
        buffer,
        mimeType: job.upload.mimeType,
        existingTypes,
      });

      // Log classification usage
      const classifyCost = estimateCost(
        classification.modelUsed,
        classification.inputTokens,
        classification.outputTokens,
      );
      await prisma.usageEvent.create({
        data: {
          orgId: ctx.orgId,
          extractionJobId: jobId,
          eventType: "classification",
          modelUsed: classification.modelUsed,
          inputTokens: classification.inputTokens,
          outputTokens: classification.outputTokens,
          costUsd: classifyCost.costUsd,
          costAed: classifyCost.costAed,
          createdBy: ctx.userId,
        },
      });
      classificationLogged = true;

      if (classification.matched_record_type_id && classification.match_confidence >= 0.8) {
        // High-confidence match — use existing type
        const existing = existingTypes.find((t) => t.id === classification.matched_record_type_id);
        if (existing) {
          classifiedTypeId = existing.id;
        }
      }
      // If no high-confidence match, classifiedTypeId stays null and extraction doc_type drives it
    } catch (err) {
      // Classification is best-effort; if it fails, fall through to extraction-driven type
      if (!classificationLogged) {
        console.error("[extraction] classification failed:", err);
      }
    }

    // Step 2: Extract structured data from the document
    const result = await extractDocument(buffer, job.upload.mimeType);

    // Resolve the record type
    let recordType: { id: string; version: number };
    if (classifiedTypeId) {
      const rt = await prisma.recordType.findUniqueOrThrow({ where: { id: classifiedTypeId } });
      recordType = { id: rt.id, version: rt.version };
    } else {
      // No confident match — check if doc_type name matches an existing type or create draft
      const matchByName = existingTypes.find(
        (t) => t.name.toLowerCase() === result.output.doc_type.toLowerCase(),
      );
      if (matchByName) {
        const rt = await prisma.recordType.findUniqueOrThrow({ where: { id: matchByName.id } });
        recordType = { id: rt.id, version: rt.version };
      } else {
        recordType = await findOrCreateDraftRecordType(ctx, result.output.doc_type);
      }
    }

    // Step 3: Persist field definitions
    const fieldDefs = await upsertFields(ctx, recordType, result.output.fields);

    // Step 4: Compute auto-approve status
    const threshold = await getAutoApproveThreshold(ctx);
    const allConfident = result.output.fields.every(
      (f) => f.confidence == null || f.confidence >= threshold,
    );

    // Step 5: Create the Record
    const record = await prisma.record.create({
      data: {
        orgId: ctx.orgId,
        uploadId: job.uploadId,
        recordTypeId: recordType.id,
        recordTypeVersion: recordType.version,
        extractionJobId: jobId,
        title: result.output.title,
        status: "needs_review",
        createdBy: ctx.userId,
      },
    });

    // Step 6: Create FieldValues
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

    // Step 7: Run validation (deterministic + AI)
    await validateRecord(ctx, record.id, jobId);

    // Step 8: Re-evaluate auto-approve after validation
    const unresolvedErrorFlags = await prisma.recordFlag.count({
      where: { recordId: record.id, severity: "error", resolvedAt: null },
    });

    const finalStatus = allConfident && unresolvedErrorFlags === 0 ? "auto_approved" : "needs_review";
    await prisma.record.update({
      where: { id: record.id },
      data: { status: finalStatus, updatedBy: ctx.userId },
    });

    // Step 9: Persist extraction metadata + log usage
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

    await prisma.usageEvent.create({
      data: {
        orgId: ctx.orgId,
        extractionJobId: jobId,
        eventType: "extraction",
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
      data: { status: "failed", completedAt: new Date(), errorMessage: message },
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
