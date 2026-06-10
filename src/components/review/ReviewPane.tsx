"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FieldRow, type FieldValue } from "./FieldRow";
import { FlagsStrip } from "./FlagsStrip";

interface Flag {
  id: string;
  fieldKey: string | null;
  severity: string;
  code: string;
  message: string;
  source: string;
  resolvedAt: string | null;
}

interface ReviewRecord {
  id: string;
  title: string;
  status: string;
  recordType: { id: string; name: string; status?: string };
  upload: { id: string; originalName: string; mimeType: string };
  fieldValues: FieldValue[];
  flags?: Flag[];
}

interface ReviewPaneProps {
  record: ReviewRecord;
  recordTypes: { id: string; name: string }[];
}

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  review: "Review",
  confirmed: "Confirmed",
  needs_review: "Needs Review",
  auto_approved: "Auto-Approved",
};

export function ReviewPane({ record: initial }: ReviewPaneProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [status, setStatus] = useState(initial.status);
  const [fieldValues, setFieldValues] = useState<FieldValue[]>(initial.fieldValues);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        void handleSave("stay");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const handleChange = useCallback((id: string, patch: Partial<FieldValue>) => {
    setFieldValues((prev) =>
      prev.map((fv) => (fv.id === id ? { ...fv, ...patch } : fv)),
    );
    setSaved(false);
  }, []);

  async function handleSave(next: "stay" | "next") {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/records/${initial.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          status: "confirmed",
          fieldValues: fieldValues.map((fv) => ({
            fieldValueId: fv.id,
            userValue: fv.userValue,
            userAmount: fv.userAmount ? Number(fv.userAmount) : null,
            userCurrency: fv.userCurrency,
          })),
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error ?? "Save failed");
        return;
      }
      setSaved(true);
      setStatus("confirmed");

      if (next === "next") {
        const nextRes = await fetch(`/api/records?status=needs_review&pageSize=2`);
        const nextData = await nextRes.json();
        const nextRecord = nextData.records?.find((r: { id: string }) => r.id !== initial.id);
        if (nextRecord?.extractionJobId) {
          router.push(`/review/${nextRecord.extractionJobId}`);
        } else {
          router.push("/queue");
        }
      }
    } finally {
      setSaving(false);
    }
  }

  const isDraftType = initial.recordType.status === "draft";

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 py-4 border-b border-zinc-200 shrink-0">
        {isDraftType && (
          <div className="mb-3 px-3 py-2 rounded bg-amber-50 border border-amber-200 text-[12px] text-amber-700">
            <strong>Draft document type:</strong> &quot;{initial.recordType.name}&quot; was created with low classification confidence.
            Review the type in{" "}
            <a href="/record-types" className="underline">Document Types</a>.
          </div>
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full text-[15px] font-semibold text-zinc-900 bg-transparent border-none outline-none focus:ring-1 focus:ring-accent-400 rounded px-1 -ml-1"
              placeholder="Record title"
            />
            <div className="flex items-center gap-2 mt-1">
              <span className="inline-flex px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[11px] font-medium">
                {STATUS_LABEL[status] ?? status}
              </span>
              <span className="text-[12px] text-zinc-400">{initial.recordType.name}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {saved && (
              <span className="text-[12px] text-emerald-600 font-medium">Saved</span>
            )}
            <button
              disabled={saving}
              onClick={() => handleSave("next")}
              className="px-3 py-1.5 rounded border border-zinc-200 text-[13px] text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition-colors"
            >
              Save &amp; Next
            </button>
            <button
              disabled={saving}
              onClick={() => handleSave("stay")}
              className="px-3 py-1.5 rounded bg-accent-600 text-white text-[13px] font-medium hover:bg-accent-700 disabled:opacity-50 transition-colors"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mx-5 mt-3 rounded bg-red-50 border border-red-200 px-3 py-2 text-[12px] text-red-600">
          {error}
        </div>
      )}

      {/* Field list */}
      <div className="flex-1 overflow-y-auto px-5 py-4">
        {initial.flags && initial.flags.length > 0 && (
          <FlagsStrip recordId={initial.id} flags={initial.flags} />
        )}

        {fieldValues.length === 0 && (
          <p className="text-[13px] text-zinc-400 py-8 text-center">
            No fields were extracted.
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          {fieldValues.map((fv) => (
            <FieldRow
              key={fv.id}
              fv={fv}
              onChange={handleChange}
              onFocus={() => setFocusedId(fv.id)}
              isFocused={focusedId === fv.id}
            />
          ))}
        </div>
      </div>

      <div className="px-5 py-3 border-t border-zinc-200 shrink-0">
        <p className="text-[11px] text-zinc-400 text-center">
          Tab between fields · Cmd+Enter to save
        </p>
      </div>
    </div>
  );
}
