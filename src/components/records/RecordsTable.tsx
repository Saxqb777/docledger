"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";

interface RecordSummary {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  extractionJobId: string | null;
  recordType: { id: string; name: string };
  upload: { id: string; originalName: string; mimeType: string };
  fieldValues: { field: { label: string; fieldType: string }; aiValue: string | null; userValue: string | null; aiAmount: string | null; userAmount: string | null; aiCurrency: string | null; userCurrency: string | null }[];
}

interface RecordType { id: string; name: string }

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

  async function handleExport() {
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

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[200px] max-w-sm">
          <Input
            placeholder="Search records…"
            value={search}
            onChange={(e) => pushParam("search", e.target.value)}
          />
        </div>
        <select
          value={status}
          onChange={(e) => pushParam("status", e.target.value)}
          className="h-9 rounded-lg border border-ink-200 px-3 text-sm text-ink-700 bg-white focus:outline-none focus:ring-1 focus:ring-accent-400"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="review">Review</option>
          <option value="confirmed">Confirmed</option>
        </select>
        {recordTypes.length > 0 && (
          <select
            value={recordTypeId}
            onChange={(e) => pushParam("recordTypeId", e.target.value)}
            className="h-9 rounded-lg border border-ink-200 px-3 text-sm text-ink-700 bg-white focus:outline-none focus:ring-1 focus:ring-accent-400"
          >
            <option value="">All types</option>
            {recordTypes.map((rt) => (
              <option key={rt.id} value={rt.id}>{rt.name}</option>
            ))}
          </select>
        )}
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-ink-400">{total} record{total !== 1 ? "s" : ""}</span>
          <Button variant="secondary" size="sm" onClick={handleExport}>
            Export .xlsx
          </Button>
          <Link href="/upload">
            <Button size="sm">Upload</Button>
          </Link>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-ink-200 overflow-hidden bg-white">
        <table className="w-full text-sm">
          <thead className="bg-ink-50 border-b border-ink-200">
            <tr>
              {[
                { label: "Title", col: "title" },
                { label: "Type", col: null },
                { label: "Status", col: "status" },
                { label: "Created", col: "createdAt" },
              ].map(({ label, col }) => (
                <th
                  key={label}
                  className={`px-4 py-3 text-left text-xs font-semibold text-ink-500 uppercase tracking-wide ${col ? "cursor-pointer select-none hover:text-ink-800" : ""}`}
                  onClick={col ? () => toggleSort(col) : undefined}
                >
                  {label}
                  {col && <SortIcon col={col} />}
                </th>
              ))}
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-16 text-center">
                  <Spinner className="mx-auto text-accent-500" />
                </td>
              </tr>
            ) : records.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-16 text-center text-ink-400 text-sm">
                  No records found.{" "}
                  <Link href="/upload" className="text-accent-600 underline">Upload a document</Link>{" "}
                  to get started.
                </td>
              </tr>
            ) : (
              records.map((r) => (
                <tr key={r.id} className="hover:bg-ink-50/60 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink-900 line-clamp-1">{r.title}</p>
                    <p className="text-xs text-ink-400 mt-0.5 line-clamp-1">{r.upload.originalName}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-500">{r.recordType.name}</td>
                  <td className="px-4 py-3">
                    <Badge variant={r.status as "draft" | "review" | "confirmed"}>
                      {r.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-ink-400 text-xs whitespace-nowrap">
                    {new Date(r.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={r.extractionJobId ? `/review/${r.extractionJobId}` : `/records/${r.id}`}
                      className="text-xs text-accent-600 hover:text-accent-800 font-medium"
                    >
                      Open →
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={page <= 1}
            onClick={() => pushParam("page", String(page - 1))}
          >
            ← Prev
          </Button>
          <span className="text-sm text-ink-500">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="ghost"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => pushParam("page", String(page + 1))}
          >
            Next →
          </Button>
        </div>
      )}
    </div>
  );
}
