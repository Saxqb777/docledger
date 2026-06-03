"use client";

import { useRef } from "react";
import { clsx } from "clsx";

export interface FieldValue {
  id: string;
  field: {
    id: string;
    name: string;
    label: string;
    fieldType: string;
    displayOrder: number;
    isRequired: boolean;
  };
  aiValue: string | null;
  aiAmount: string | null;
  aiCurrency: string | null;
  userValue: string | null;
  userAmount: string | null;
  userCurrency: string | null;
  wasEdited: boolean;
  confidenceScore: number | null;
}

interface FieldRowProps {
  fv: FieldValue;
  onChange: (id: string, patch: Partial<FieldValue>) => void;
  onFocus?: () => void;
  isFocused?: boolean;
}

export function FieldRow({ fv, onChange, onFocus, isFocused }: FieldRowProps) {
  const isMoney = fv.field.fieldType === "money";
  const inputRef = useRef<HTMLInputElement>(null);

  const displayValue = isMoney
    ? (fv.userAmount ?? fv.aiAmount ?? "")
    : (fv.userValue ?? fv.aiValue ?? "");
  const displayCurrency = fv.userCurrency ?? fv.aiCurrency ?? "AED";

  const aiValue = isMoney
    ? [fv.aiAmount, fv.aiCurrency].filter(Boolean).join(" ") || "—"
    : fv.aiValue ?? "—";

  const confidence = fv.confidenceScore;
  const confidenceColor =
    confidence == null ? "bg-ink-200"
    : confidence >= 0.8 ? "bg-emerald-400"
    : confidence >= 0.5 ? "bg-amber-400"
    : "bg-red-400";

  return (
    <div
      className={clsx(
        "group px-4 py-3 rounded-lg border transition-colors",
        isFocused ? "border-accent-300 bg-accent-50/60" : "border-ink-100 bg-white hover:border-ink-200",
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <label className="text-xs font-medium text-ink-500 uppercase tracking-wide">
          {fv.field.label}
          {fv.field.isRequired && <span className="text-red-400 ml-0.5">*</span>}
        </label>
        <div className="flex items-center gap-1.5">
          {fv.wasEdited && (
            <span className="text-[10px] text-accent-600 font-medium">edited</span>
          )}
          {confidence != null && (
            <div
              className={clsx("h-1.5 w-1.5 rounded-full shrink-0", confidenceColor)}
              title={`Confidence: ${Math.round(confidence * 100)}%`}
            />
          )}
        </div>
      </div>

      <div className="flex gap-2">
        {isMoney && (
          <select
            value={displayCurrency.toString()}
            onChange={(e) => onChange(fv.id, { userCurrency: e.target.value, wasEdited: true })}
            className="h-8 rounded-md border border-ink-200 px-2 text-xs text-ink-700 bg-white focus:outline-none focus:ring-1 focus:ring-accent-400"
          >
            {["AED", "USD", "EUR", "GBP", "SAR", "QAR", "KWD", "BHD", "OMR"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
        <input
          ref={inputRef}
          type={isMoney ? "number" : "text"}
          step={isMoney ? "0.01" : undefined}
          value={displayValue?.toString() ?? ""}
          placeholder={isMoney ? "0.00" : "—"}
          onFocus={onFocus}
          onChange={(e) => {
            if (isMoney) {
              onChange(fv.id, {
                userAmount: e.target.value ? parseFloat(e.target.value) as unknown as null : null,
                wasEdited: true,
              });
            } else {
              onChange(fv.id, { userValue: e.target.value, wasEdited: true });
            }
          }}
          className={clsx(
            "flex-1 h-8 rounded-md border px-3 text-sm text-ink-900",
            "focus:outline-none focus:ring-1 focus:ring-accent-400 focus:border-accent-400",
            isFocused ? "border-accent-300" : "border-ink-200",
          )}
        />
      </div>

      {/* Show the original AI value if the field has been edited */}
      {fv.wasEdited && (
        <p className="mt-1 text-[11px] text-ink-400">AI: {aiValue}</p>
      )}
    </div>
  );
}
