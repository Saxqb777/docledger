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

const CURRENCIES = ["AED", "USD", "EUR", "GBP", "SAR", "QAR", "KWD", "BHD", "OMR"];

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
    confidence == null
      ? "bg-zinc-300"
      : confidence >= 0.8
        ? "bg-emerald-400"
        : confidence >= 0.5
          ? "bg-amber-400"
          : "bg-red-400";

  return (
    <div
      className={clsx(
        "group px-4 py-3 rounded border transition-colors",
        isFocused
          ? "border-accent-300 bg-accent-50"
          : "border-zinc-200 bg-white hover:border-zinc-300",
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label className="text-[11px] font-medium text-zinc-500 uppercase tracking-wide">
          {fv.field.label}
          {fv.field.isRequired && <span className="text-red-500 ml-0.5">*</span>}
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
            className="h-8 rounded border border-zinc-200 px-2 text-[13px] text-zinc-700 bg-white focus:outline-none focus:border-accent-400"
          >
            {CURRENCIES.map((c) => (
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
                userAmount: e.target.value ? (parseFloat(e.target.value) as unknown as null) : null,
                wasEdited: true,
              });
            } else {
              onChange(fv.id, { userValue: e.target.value, wasEdited: true });
            }
          }}
          className={clsx(
            "flex-1 h-8 rounded border px-3 text-[13px] text-zinc-900",
            "focus:outline-none focus:border-accent-400",
            isFocused ? "border-accent-300" : "border-zinc-200",
          )}
        />
      </div>

      {fv.wasEdited && (
        <p className="mt-1 text-[11px] text-zinc-400">AI: {aiValue}</p>
      )}
    </div>
  );
}
