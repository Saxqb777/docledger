"use client";

import { useCallback, useState } from "react";
import { clsx } from "clsx";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/Spinner";
import { Button } from "@/components/ui/Button";

const ACCEPTED = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const ACCEPTED_EXT = ".pdf,.png,.jpg,.jpeg,.webp";

type Phase = "idle" | "uploading" | "extracting" | "error";

export function DropZone({ samplePath }: { samplePath?: string }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [docType, setDocType] = useState<string | null>(null);

  const process = useCallback(
    async (file: File) => {
      setErrorMsg("");

      // Client-side pre-flight
      if (!ACCEPTED.includes(file.type)) {
        setErrorMsg("Unsupported file type. Please upload a PDF, PNG, JPEG, or WEBP.");
        return;
      }
      if (file.size > 20 * 1024 * 1024) {
        setErrorMsg("File is too large. Maximum size is 20 MB.");
        return;
      }

      setPhase("uploading");

      const fd = new FormData();
      fd.append("file", file);

      const uploadRes = await fetch("/api/uploads", { method: "POST", body: fd });
      const uploadData = await uploadRes.json();

      if (!uploadRes.ok) {
        setPhase("error");
        setErrorMsg(uploadData.error ?? "Upload failed.");
        return;
      }

      if (uploadData.isDuplicate) {
        // File already processed — jump straight to the existing record
        if (uploadData.existingRecordId) {
          router.push(`/records/${uploadData.existingRecordId}`);
        } else {
          router.push("/records");
        }
        return;
      }

      const { jobId } = uploadData;
      setPhase("extracting");

      // Poll job status every 1.5 s
      const poll = setInterval(async () => {
        const jobRes = await fetch(`/api/jobs/${jobId}`);
        const job = await jobRes.json();

        if (job.status === "done") {
          clearInterval(poll);
          if (job.detectedDocType) setDocType(job.detectedDocType);
          router.push(`/review/${jobId}`);
        } else if (job.status === "failed") {
          clearInterval(poll);
          setPhase("error");
          setErrorMsg(job.errorMessage ?? "Extraction failed. Please try again.");
        }
      }, 1500);
    },
    [router],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) void process(file);
    },
    [process],
  );

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) void process(file);
      e.target.value = "";
    },
    [process],
  );

  if (phase === "uploading" || phase === "extracting") {
    return <ExtractingState phase={phase} docType={docType} />;
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <label
        htmlFor="file-upload"
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={onDrop}
        className={clsx(
          "w-full max-w-xl flex flex-col items-center justify-center gap-4",
          "rounded-2xl border-2 border-dashed px-8 py-16 cursor-pointer transition-colors",
          isDragOver
            ? "border-accent-400 bg-accent-50"
            : "border-ink-200 bg-white hover:border-accent-300 hover:bg-accent-50/40",
        )}
      >
        <input
          id="file-upload"
          type="file"
          accept={ACCEPTED_EXT}
          className="sr-only"
          onChange={onInputChange}
        />
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-accent-100">
          <svg className="h-7 w-7 text-accent-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-ink-700">
            Drop a document here or{" "}
            <span className="text-accent-600 underline underline-offset-2">browse</span>
          </p>
          <p className="mt-1 text-xs text-ink-400">PDF (up to 15 pages), PNG, JPEG, WEBP — max 20 MB</p>
        </div>
      </label>

      {errorMsg && (
        <div className="w-full max-w-xl rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {samplePath && (
        <p className="text-xs text-ink-400">
          No file yet?{" "}
          <button
            className="text-accent-600 underline underline-offset-2"
            onClick={async () => {
              const res = await fetch(samplePath);
              const blob = await res.blob();
              const file = new File([blob], "sample-invoice.pdf", { type: "application/pdf" });
              void process(file);
            }}
          >
            Process the sample invoice
          </button>
        </p>
      )}
    </div>
  );
}

function ExtractingState({ phase, docType }: { phase: "uploading" | "extracting"; docType: string | null }) {
  return (
    <div className="flex flex-col items-center gap-6 w-full max-w-xl">
      <div className="w-full rounded-2xl border border-accent-200 bg-accent-50 px-8 py-12 flex flex-col items-center gap-5">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div className="absolute inset-0 rounded-full border-4 border-accent-200" />
          <div className="absolute inset-0 rounded-full border-4 border-t-accent-500 animate-spin" />
          <svg className="h-7 w-7 text-accent-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <div className="text-center">
          <p className="font-semibold text-ink-900">
            {phase === "uploading" ? "Uploading…" : "Extracting fields with AI…"}
          </p>
          {docType && (
            <p className="mt-1 text-sm text-accent-600">Detected: {docType}</p>
          )}
          {phase === "extracting" && (
            <p className="mt-2 text-xs text-ink-400">
              Reading every page of your document. You can close this tab — the job will finish.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
