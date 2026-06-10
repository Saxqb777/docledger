"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { clsx } from "clsx";

interface QueueRecord {
  id: string;
  title: string;
  status: string;
  extractionJobId: string | null;
  recordType: { name: string };
  upload: { originalName: string };
  flags: { severity: string }[];
  minConfidence?: number | null;
  updatedAt?: string;
}

interface QueueTableProps {
  records: QueueRecord[];
  tab: "review" | "approved";
}

export function QueueTable({ records, tab }: QueueTableProps) {
  const router = useRouter();
  const [selected, setSelected] = useState(0);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);

  useEffect(() => {
    setSelected(0);
  }, [tab]);

  useEffect(() => {
    rowRefs.current[selected]?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      // Ignore when typing in an input
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;

      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        setSelected((s) => Math.min(s + 1, records.length - 1));
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        setSelected((s) => Math.max(s - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const rec = records[selected];
        if (rec) {
          if (tab === "review" && rec.extractionJobId) {
            router.push(`/review/${rec.extractionJobId}`);
          } else {
            router.push(`/records/${rec.id}`);
          }
        }
      } else if (e.key === "a" || e.key === "A") {
        // Quick approve
        const rec = records[selected];
        if (rec && tab === "review") {
          fetch(`/api/records/${rec.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "confirmed" }),
          }).then(() => router.refresh());
        }
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, records, tab, router]);

  if (records.length === 0) {
    return (
      <div className="py-16 text-center text-zinc-400 text-[13px]">
        {tab === "review" ? "No records pending review." : "No auto-approved records."}
      </div>
    );
  }

  return (
    <div>
      <p className="text-[11px] text-zinc-400 mb-2 px-1">
        J/K or arrows to navigate · Enter to open · A to approve
      </p>
      <div className="bg-white border border-zinc-200 rounded overflow-hidden">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50">
              <th className="text-left font-medium text-zinc-500 px-4 py-2.5">Title</th>
              <th className="text-left font-medium text-zinc-500 px-4 py-2.5">Type</th>
              <th className="text-left font-medium text-zinc-500 px-4 py-2.5">File</th>
              {tab === "review" && (
                <th className="text-left font-medium text-zinc-500 px-4 py-2.5 w-28">Min Conf.</th>
              )}
              <th className="text-left font-medium text-zinc-500 px-4 py-2.5 w-20">Flags</th>
            </tr>
          </thead>
          <tbody>
            {records.map((rec, i) => {
              const hasError = rec.flags.some((f) => f.severity === "error");
              const hasWarn = rec.flags.some((f) => f.severity === "warning");
              const href =
                tab === "review" && rec.extractionJobId
                  ? `/review/${rec.extractionJobId}`
                  : `/records/${rec.id}`;

              return (
                <tr
                  key={rec.id}
                  ref={(el) => { rowRefs.current[i] = el; }}
                  onClick={() => { setSelected(i); router.push(href); }}
                  onMouseEnter={() => setSelected(i)}
                  className={clsx(
                    "border-b border-zinc-100 last:border-0 cursor-pointer h-9 transition-colors",
                    i === selected ? "bg-accent-50" : "hover:bg-zinc-50",
                  )}
                >
                  <td className="px-4 py-0">
                    <Link
                      href={href}
                      className="font-medium text-zinc-900 hover:text-accent-600 transition-colors"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {rec.title}
                    </Link>
                  </td>
                  <td className="px-4 py-0 text-zinc-500">{rec.recordType.name}</td>
                  <td className="px-4 py-0 text-zinc-400 max-w-[180px] truncate">{rec.upload.originalName}</td>
                  {tab === "review" && (
                    <td className="px-4 py-0">
                      {rec.minConfidence != null ? (
                        <span
                          className={clsx(
                            "font-mono text-[12px]",
                            rec.minConfidence < 0.7
                              ? "text-red-600"
                              : rec.minConfidence < 0.9
                                ? "text-amber-600"
                                : "text-zinc-500",
                          )}
                        >
                          {(rec.minConfidence * 100).toFixed(0)}%
                        </span>
                      ) : (
                        <span className="text-zinc-300">—</span>
                      )}
                    </td>
                  )}
                  <td className="px-4 py-0">
                    {rec.flags.length > 0 ? (
                      <span
                        className={clsx(
                          "inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium",
                          hasError
                            ? "bg-red-50 text-red-600"
                            : hasWarn
                              ? "bg-amber-50 text-amber-700"
                              : "bg-zinc-100 text-zinc-500",
                        )}
                      >
                        {rec.flags.length}
                      </span>
                    ) : (
                      <span className="text-zinc-300">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
