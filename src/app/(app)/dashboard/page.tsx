import Link from "next/link";
import { requireAuth } from "@/lib/auth/session";
import { getDashboardStats } from "@/services/records.service";

export default async function DashboardPage() {
  const auth = await requireAuth();
  const stats = await getDashboardStats({ orgId: auth.orgId, userId: auth.userId });

  const tiles = [
    { label: "Total Records", value: stats.total, href: "/records" },
    { label: "Needs Review", value: stats.needsReview, href: "/queue", accent: true },
    { label: "Auto-Approved", value: stats.autoApproved, href: "/queue?tab=approved" },
    { label: "Open Flags", value: stats.flaggedCount, href: "/records", warn: stats.flaggedCount > 0 },
  ];

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-[18px] font-semibold text-zinc-900">Dashboard</h1>
        <p className="text-zinc-500 text-[13px] mt-1">Overview of your document processing queue.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {tiles.map((tile) => (
          <Link
            key={tile.label}
            href={tile.href}
            className="block bg-white border border-zinc-200 rounded p-5 hover:border-zinc-300 transition-colors"
          >
            <p className="text-[12px] text-zinc-500 mb-2">{tile.label}</p>
            <p
              className={
                tile.accent
                  ? "text-[28px] font-semibold text-accent-600 tabular-nums"
                  : tile.warn
                    ? "text-[28px] font-semibold text-red-600 tabular-nums"
                    : "text-[28px] font-semibold text-zinc-900 tabular-nums"
              }
            >
              {tile.value}
            </p>
          </Link>
        ))}
      </div>

      <div className="flex gap-3">
        <Link
          href="/queue"
          className="inline-flex items-center px-4 py-2 rounded bg-accent-600 text-white text-[13px] font-medium hover:bg-accent-700 transition-colors"
        >
          Open Review Queue
        </Link>
        <Link
          href="/records"
          className="inline-flex items-center px-4 py-2 rounded border border-zinc-200 text-zinc-700 text-[13px] hover:bg-zinc-50 transition-colors"
        >
          All Records
        </Link>
      </div>
    </div>
  );
}
