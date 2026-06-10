"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";

interface Flag {
  id: string;
  fieldKey: string | null;
  severity: string;
  code: string;
  message: string;
  source: string;
  resolvedAt: string | null;
}

interface FlagsStripProps {
  recordId: string;
  flags: Flag[];
}

export function FlagsStrip({ recordId, flags }: FlagsStripProps) {
  const router = useRouter();
  const [resolving, setResolving] = useState<string | null>(null);

  const unresolvedFlags = flags.filter((f) => !f.resolvedAt);

  if (unresolvedFlags.length === 0) return null;

  async function resolve(flagId: string) {
    setResolving(flagId);
    try {
      await fetch(`/api/records/${recordId}/flags`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flagId }),
      });
      router.refresh();
    } finally {
      setResolving(null);
    }
  }

  return (
    <div className="space-y-1.5 mb-4">
      {unresolvedFlags.map((flag) => (
        <div
          key={flag.id}
          className={clsx(
            "flex items-start gap-3 px-3 py-2 rounded border text-[12px]",
            flag.severity === "error"
              ? "bg-red-50 border-red-200 text-red-800"
              : flag.severity === "warning"
                ? "bg-amber-50 border-amber-200 text-amber-800"
                : "bg-zinc-50 border-zinc-200 text-zinc-600",
          )}
        >
          <span className="font-medium uppercase text-[10px] tracking-wide mt-0.5 shrink-0">
            {flag.severity}
          </span>
          <span className="flex-1">
            {flag.fieldKey && (
              <span className="font-medium">{flag.fieldKey}: </span>
            )}
            {flag.message}
            <span className="ml-1.5 text-[10px] opacity-60">
              [{flag.source}]
            </span>
          </span>
          <button
            onClick={() => resolve(flag.id)}
            disabled={resolving === flag.id}
            className="shrink-0 text-[11px] opacity-60 hover:opacity-100 transition-opacity disabled:opacity-30"
          >
            {resolving === flag.id ? "..." : "Dismiss"}
          </button>
        </div>
      ))}
    </div>
  );
}
