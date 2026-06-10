"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { clsx } from "clsx";

interface Flag { severity: string }

interface RecordSummary {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  extractionJobId: string | null;
  recordType: { id: string; name: string };
  upload: { id: string; originalName: string };
  flags?: Flag[];
}

interface RecordType { id: string; name: string }

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-zinc-100 text-zinc-600",
  review: "bg-zinc-100 text-zinc-600",
  confirmed: "bg-zinc-100 text-zinc-700",
  needs_review: "bg-amber-50 text-amber-700",
  auto_approved: "bg-zinc-100 text-zinc-600",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  review: "Review",
  confirmed: "Confirmed",
  needs_review: "Needs Review",
  auto_approved: "Auto-Approved",
};

export function RecordsTable() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [records, setRecords] = useState<RecordSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [recordTypes, setRecordTypes] = useState<RecordType[]>([]);

  const page = Number(searchParams.get("page") ?? 1);
  const search = searchParams.get("search") ?? "";
  const status = searchParams.get("status") ?? "";
  const recordTypeId = searchParams.get("recordTypeId") ?? "";
  const sortBy = searchParams.get("sortBy") ?? "createdAt";
  const sortOrder = (searchParams.get("sortOrder") ?? "desc") as "asc" | "desc";
  const pageSize = 20;

  function pushParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value); else params.delete(key);
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  function toggleSort(col: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (sortBy === col) {
      params.set("sortOrder", sortOrder === "asc" ? "desc" : "asc");
    } else {
      params.set("sortBy", col);
      params.set("sortOrder", "desc");
    }
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      sortBy,
      sortOrder,
      ...(search ? { search } : {}),
      ...(status ? { status } : {}),
      ...(recordTypeId ? { recordTypeId } : {}),
    });
    const res = await fetch(`/api/records?${params}`);
    const data = await res.json();
    setRecords(data.records ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [page, search, status, recordTypeId, sortBy, sortOrder]);

  useEffect(() => { void fetchRecords(); }, [fetchRecords]);
  useEffect(() => {
    fetch("/api/record-types").then((r) => r.json()).then(setRecordTypes).catch(() => {});
  }, []);

  const totalPages = Math.ceil(total / pageSize);

  function handleExport() {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (recordTypeId) params.set("recordTypeId", recordTypeId);
    if (search) params.set("search", search);
    window.location.href = `/api/export?${params}`;
  }

  const SortIcon = ({ col }: { col: string }) =>
    sortBy === col ? (
      <span className="ml-1 text-accent-500">{sortOrder === "asc" ? "↑" : "↓"}</span>
    ) : null;

  const selectClass = "h-8 rounded border border-zinc-200 px-2.5 text-[13px] text-zinc-700 bg-white focus:outline-none focus:border-accent-400";

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          placeholder="Search records..."
          value={search}
          onChange={(e) => pushParam("search", e.target.value)}
          className="h-8 rounded border border-zinc-200 px-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-accent-400 min-w-[180px] max-w-xs flex-1"
        />
        <select value={status} onChange={(e) => pushParam("status", e.target.value)} className={selectClass}>
          <option value="">All statuses</option>
          <option value="needs_review">Needs Review</option>
          <option value="auto_approved">Auto-Approved</option>
          <option value="confirmed">Confirmed</option>
          <option value="draft">Draft</option>
          <option value="review">Review</option>
        </select>
        {recordTypes.length > 0 && (
          <select value={recordTypeId} onChange={(e) => pushParam("recordTypeId", e.target.value)} className={selectClass}>
            <option value="">All types</option>
            {recordTypes.map((rt) => (
              <option key={rt.id} value={rt.id}>{rt.name}</option>
            ))}
          </select>
        )}
        <div className="ml-auto flex items-center gap-2.5">
          <span className="text-[12px] text-zinc-400">{total} record{total !== 1 ? "s" : ""}</span>
          <button
            onClick={handleExport}
            className="px-3 py-1.5 rounded border border-zinc-200 text-[13px] text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            Export .xlsx
          </button>
          <Link
            href="/upload"
            className="px-3 py-1.5 rounded bg-accent-600 text-white text-[13px] font-medium hover:bg-accent-700 transition-colors"
          >
            Upload
          </Link>
        </div>
      </div>

      {/* Table */}
      <div className="border border-zinc-200 rounded overflow-hidden bg-white">
        <table className="w-full text-[13px]">
          <thead className="bg-zinc-50 border-b border-zinc-200">
            <tr>
              {[
                { label: "Title", col: "title" },
                { label: "Type", col: null },
                { label: "Status", col: "status" },
                { label: "Flags", col: null },
                { label: "Created", col: "createdAt" },
              ].map(({ label, col }) => (
                <th
                  key={label}
                  className={clsx(
                    "px-4 py-2.5 text-left text-[11px] font-medium text-zinc-500",
                    col ? "cursor-pointer select-none hover:text-zinc-900" : "",
                  )}
                  onClick={col ? () => toggleSort(col) : undefined}
                >
                  {label}
                  {col && <SortIcon col={col} />}
                </th>
              ))}
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-[13px] text-zinc-400">
                  Loading...
                </td>
              </tr>
            ) : records.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-[13px] text-zinc-400">
                  No records found.{" "}
                  <Link href="/upload" className="text-accent-600 underline">Upload a document</Link>{" "}
                  to get started.
                </td>
              </tr>
            ) : (
              records.map((r) => {
                const hasError = r.flags?.some((f) => f.severity === "error");
                const hasWarn = r.flags?.some((f) => f.severity === "warning");
                const flagCount = r.flags?.length ?? 0;

                return (
                  <tr key={r.id} className="hover:bg-zinc-50 transition-colors h-9">
                    <td className="px-4 py-0">
                      <p className="font-medium text-zinc-900 truncate max-w-[220px]">{r.title}</p>
                      <p className="text-[11px] text-zinc-400 truncate max-w-[220px]">{r.upload.originalName}</p>
                    </td>
                    <td className="px-4 py-0 text-zinc-500">{r.recordType.name}</td>
                    <td className="px-4 py-0">
                      <span className={clsx("inline-flex px-2 py-0.5 rounded text-[11px] font-medium", STATUS_COLORS[r.status] ?? "bg-zinc-100 text-zinc-600")}>
                        {STATUS_LABELS[r.status] ?? r.status}
                      </span>
                    </td>
                    <td className="px-4 py-0">
                      {flagCount > 0 ? (
                        <span className={clsx(
                          "inline-flex px-1.5 py-0.5 rounded text-[11px] font-medium",
                          hasError ? "bg-red-50 text-red-600" : hasWarn ? "bg-amber-50 text-amber-700" : "bg-zinc-100 text-zinc-500",
                        )}>
                          {flagCount}
                        </span>
                      ) : (
                        <span className="text-zinc-300 text-[11px]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-0 text-zinc-400 text-[12px] whitespace-nowrap font-mono">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-0 text-right">
                      <Link
                        href={r.extractionJobId ? `/review/${r.extractionJobId}` : `/records`}
                        className="text-[12px] text-accent-600 hover:text-accent-700 font-medium"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            disabled={page <= 1}
            onClick={() => pushParam("page", String(page - 1))}
            className="px-3 py-1.5 rounded border border-zinc-200 text-[13px] text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 transition-colors"
          >
            Prev
          </button>
          <span className="text-[12px] text-zinc-500">Page {page} of {totalPages}</span>
          <button
            disabled={page >= totalPages}
            onClick={() => pushParam("page", String(page + 1))}
            className="px-3 py-1.5 rounded border border-zinc-200 text-[13px] text-zinc-600 hover:bg-zinc-50 disabled:opacity-40 transition-colors"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
