import { requireAuth } from "@/lib/auth/session";
import { listNeedsReview, listAutoApproved } from "@/services/records.service";
import { QueueTable } from "@/components/queue/QueueTable";
import { DropZone } from "@/components/upload/DropZone";

interface Props {
  searchParams: Promise<{ tab?: string }>;
}

export default async function QueuePage({ searchParams }: Props) {
  const auth = await requireAuth();
  const { tab: rawTab } = await searchParams;
  const tab = rawTab === "approved" ? "approved" : "review";

  const ctx = { orgId: auth.orgId, userId: auth.userId };
  const [needsReview, autoApproved] = await Promise.all([
    listNeedsReview(ctx),
    listAutoApproved(ctx),
  ]);

  const reviewRecords = needsReview.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    extractionJobId: r.extractionJobId,
    recordType: r.recordType,
    upload: r.upload,
    flags: r.flags,
    minConfidence: r.minConfidence,
  }));

  const approvedRecords = autoApproved.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    extractionJobId: r.extractionJobId,
    recordType: r.recordType,
    upload: r.upload,
    flags: r.flags,
  }));

  return (
    <div className="flex flex-col h-full">
      {/* Upload strip */}
      <div className="border-b border-zinc-200 bg-white px-8 py-4 shrink-0">
        <DropZone compact />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto px-8 py-6">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-[16px] font-semibold text-zinc-900">Queue</h1>
            <div className="flex bg-zinc-100 rounded p-0.5">
              <a
                href="/queue"
                className={`px-3 py-1 rounded text-[12px] font-medium transition-colors ${
                  tab === "review"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-700"
                }`}
              >
                Needs Review
                {needsReview.length > 0 && (
                  <span className="ml-1.5 bg-accent-600 text-white text-[10px] rounded-full px-1.5 py-0.5">
                    {needsReview.length}
                  </span>
                )}
              </a>
              <a
                href="/queue?tab=approved"
                className={`px-3 py-1 rounded text-[12px] font-medium transition-colors ${
                  tab === "approved"
                    ? "bg-white text-zinc-900 shadow-sm"
                    : "text-zinc-500 hover:text-zinc-700"
                }`}
              >
                Auto-Approved
                {autoApproved.length > 0 && (
                  <span className="ml-1.5 bg-zinc-400 text-white text-[10px] rounded-full px-1.5 py-0.5">
                    {autoApproved.length}
                  </span>
                )}
              </a>
            </div>
          </div>

          <QueueTable
            records={tab === "review" ? reviewRecords : approvedRecords}
            tab={tab}
          />
        </div>
      </div>
    </div>
  );
}
