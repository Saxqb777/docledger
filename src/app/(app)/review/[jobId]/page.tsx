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

  // If still processing, render the polling client component
  if (job.status === "queued" || job.status === "processing") {
    return <JobPoller jobId={jobId} />;
  }

  if (job.status === "failed") {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center max-w-sm p-8">
          <div className="text-4xl mb-4">⚠️</div>
          <h2 className="font-semibold text-ink-900 mb-2">Extraction failed</h2>
          <p className="text-sm text-ink-500 mb-6">{job.errorMessage ?? "An unknown error occurred."}</p>
          <a
            href="/upload"
            className="text-sm text-accent-600 underline underline-offset-2"
          >
            Try uploading again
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
      {/* Left: document viewer (60% width) */}
      <div className="flex-[3] min-w-0 p-4 overflow-auto bg-ink-100">
        <DocViewer
          uploadId={record.upload.id}
          mimeType={record.upload.mimeType}
          originalName={record.upload.originalName}
        />
      </div>

      {/* Divider */}
      <div className="w-px bg-ink-200 shrink-0" />

      {/* Right: field editor (40% width) */}
      <div className="flex-[2] min-w-0 overflow-auto bg-white">
        <ReviewPane
          record={{
            id: record.id,
            title: record.title,
            status: record.status,
            recordType: record.recordType,
            upload: record.upload,
            fieldValues: record.fieldValues as Parameters<typeof ReviewPane>[0]["record"]["fieldValues"],
          }}
          recordTypes={recordTypes}
        />
      </div>
    </div>
  );
}
