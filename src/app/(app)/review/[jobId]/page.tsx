import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getJobStatus } from "@/services/extraction.service";
import { getRecord } from "@/services/records.service";
import { listRecordTypes } from "@/services/record-types.service";
import { DocViewer } from "@/components/review/DocViewer";
import { ReviewPane } from "@/components/review/ReviewPane";
import { JobPoller } from "./JobPoller";

export const metadata = { title: "Review — DocLedger" };

interface Props {
  params: Promise<{ jobId: string }>;
}

export default async function ReviewPage({ params }: Props) {
  const session = await getSession();
  if (!session.userId || !session.orgId) redirect("/login");

  const { jobId } = await params;
  const ctx = { orgId: session.orgId, userId: session.userId };

  const job = await getJobStatus(ctx, jobId);
  if (!job) notFound();

  if (job.status === "queued" || job.status === "processing") {
    return <JobPoller jobId={jobId} />;
  }

  if (job.status === "failed") {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center max-w-sm p-8">
          <h2 className="font-semibold text-zinc-900 mb-2 text-[15px]">Extraction failed</h2>
          <p className="text-[13px] text-zinc-500 mb-6">{job.errorMessage ?? "An unknown error occurred."}</p>
          <a href="/queue" className="text-[13px] text-accent-600 underline underline-offset-2">
            Back to queue
          </a>
        </div>
      </div>
    );
  }

  const recordId = job.records[0]?.id;
  if (!recordId) notFound();

  const [record, recordTypes] = await Promise.all([
    getRecord(ctx, recordId),
    listRecordTypes(ctx),
  ]);

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-[3] min-w-0 p-4 overflow-auto bg-zinc-100">
        <DocViewer
          uploadId={record.upload.id}
          mimeType={record.upload.mimeType}
          originalName={record.upload.originalName}
        />
      </div>

      <div className="w-px bg-zinc-200 shrink-0" />

      <div className="flex-[2] min-w-0 overflow-auto bg-white">
        <ReviewPane
          record={{
            id: record.id,
            title: record.title,
            status: record.status,
            recordType: record.recordType,
            upload: record.upload,
            fieldValues: record.fieldValues as Parameters<typeof ReviewPane>[0]["record"]["fieldValues"],
            flags: record.flags.map((f) => ({
              ...f,
              resolvedAt: f.resolvedAt ? f.resolvedAt.toISOString() : null,
            })),
          }}
          recordTypes={recordTypes}
        />
      </div>
    </div>
  );
}
