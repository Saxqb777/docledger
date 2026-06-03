"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { FieldRow, type FieldValue } from "./FieldRow";

interface ReviewRecord {
  id: string;
  title: string;
  status: string;
  recordType: { id: string; name: string };
  upload: { id: string; originalName: string; mimeType: string };
  fieldValues: FieldValue[];
}

interface ReviewPaneProps {
  record: ReviewRecord;
  recordTypes: { id: string; name: string }[];
}

export function ReviewPane({ record: initial, recordTypes }: ReviewPaneProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [status, setStatus] = useState(initial.status);
  const [fieldValues, setFieldValues] = useState<FieldValue[]>(initial.fieldValues);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // Keyboard: Cmd/Ctrl+Enter = save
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
        // Find the next pending review record
        const nextRes = await fetch(`/api/records?status=review&pageSize=2`);
        const nextData = await nextRes.json();
        const nextRecord = nextData.records?.find((r: { id: string }) => r.id !== initial.id);
        if (nextRecord?.extractionJobId) {
          router.push(`/review/${nextRecord.extractionJobId}`);
        } else {
          router.push("/records");
        }
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 py-4 border-b border-ink-100 flex items-start justify-between gap-3 shrink-0">
        <div className="flex-1 min-w-0">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full text-base font-semibold text-ink-900 bg-transparent border-none outline-none focus:ring-1 focus:ring-accent-400 rounded px-1 -ml-1"
            placeholder="Record title"
          />
          <div className="flex items-center gap-2 mt-1">
            <Badge
              variant={
                status === "confirmed" ? "confirmed"
                : status === "review" ? "review"
                : "draft"
              }
            >
              {status}
            </Badge>
            <span className="text-xs text-ink-400">{initial.recordType.name}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {saved && (
            <span className="text-xs text-emerald-600 font-medium">Saved ✓</span>
          )}
          <Button
            variant="secondary"
            size="sm"
            loading={saving}
            onClick={() => handleSave("next")}
          >
            Save &amp; Next
          </Button>
          <Button
            size="sm"
            loading={saving}
            onClick={() => handleSave("stay")}
          >
            Save
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-5 mt-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      )}

      {/* Field list */}
      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-2">
        {fieldValues.length === 0 && (
          <p className="text-sm text-ink-400 py-4 text-center">
            No fields were extracted. Add them manually below.
          </p>
        )}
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

      <div className="px-5 py-3 border-t border-ink-100 shrink-0">
        <p className="text-[11px] text-ink-300 text-center">
          Tab between fields · Cmd+Enter to save
        </p>
      </div>
    </div>
  );
}
