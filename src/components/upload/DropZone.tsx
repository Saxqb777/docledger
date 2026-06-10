"use client";

import { useCallback, useState } from "react";
import { clsx } from "clsx";
import { useRouter } from "next/navigation";

const ACCEPTED = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const ACCEPTED_EXT = ".pdf,.png,.jpg,.jpeg,.webp";

type Phase = "idle" | "uploading" | "extracting" | "error";

interface DropZoneProps {
  samplePath?: string;
  compact?: boolean;
}

export function DropZone({ samplePath, compact = false }: DropZoneProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);

  const process = useCallback(
    async (file: File) => {
      setErrorMsg("");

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
        if (uploadData.existingRecordId) {
          router.push(`/records/${uploadData.existingRecordId}`);
        } else {
          router.push("/records");
        }
        return;
      }

      const { jobId } = uploadData;
      setPhase("extracting");

      const poll = setInterval(async () => {
        const jobRes = await fetch(`/api/jobs/${jobId}`);
        const job = await jobRes.json();

        if (job.status === "done") {
          clearInterval(poll);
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

  if (compact) {
    // Compact mode: horizontal strip for the Queue page
    if (phase === "uploading" || phase === "extracting") {
      return (
        <div className="flex items-center gap-3 text-[13px] text-zinc-600">
          <div className="h-4 w-4 rounded-full border-2 border-t-accent-500 border-zinc-200 animate-spin" />
          {phase === "uploading" ? "Uploading..." : "Extracting with AI..."}
        </div>
      );
    }

    return (
      <div className="flex items-center gap-4">
        <label
          htmlFor="compact-upload"
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={onDrop}
          className={clsx(
            "flex items-center gap-2 px-4 py-2 rounded border cursor-pointer text-[13px] transition-colors",
            isDragOver
              ? "border-accent-400 bg-accent-50 text-accent-700"
              : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900",
          )}
        >
          <input id="compact-upload" type="file" accept={ACCEPTED_EXT} className="sr-only" onChange={onInputChange} />
          <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
          </svg>
          Upload document
        </label>
        {errorMsg && <p className="text-[12px] text-red-600">{errorMsg}</p>}
      </div>
    );
  }

  // Full mode
  if (phase === "uploading" || phase === "extracting") {
    return <ExtractingState phase={phase} />;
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
          "rounded border-2 border-dashed px-8 py-16 cursor-pointer transition-colors",
          isDragOver
            ? "border-accent-400 bg-accent-50"
            : "border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50",
        )}
      >
        <input
          id="file-upload"
          type="file"
          accept={ACCEPTED_EXT}
          className="sr-only"
          onChange={onInputChange}
        />
        <div className="flex h-12 w-12 items-center justify-center rounded bg-zinc-100">
          <svg className="h-6 w-6 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <div className="text-center">
          <p className="text-[13px] font-medium text-zinc-700">
            Drop a document here or{" "}
            <span className="text-accent-600">browse</span>
          </p>
          <p className="mt-1 text-[12px] text-zinc-400">PDF (up to 15 pages), PNG, JPEG, WEBP — max 20 MB</p>
        </div>
      </label>

      {errorMsg && (
        <div className="w-full max-w-xl rounded border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
          {errorMsg}
        </div>
      )}

      {samplePath && (
        <p className="text-[12px] text-zinc-400">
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

function ExtractingState({ phase }: { phase: "uploading" | "extracting" }) {
  return (
    <div className="flex flex-col items-center gap-6 w-full max-w-xl">
      <div className="w-full rounded border border-zinc-200 bg-zinc-50 px-8 py-12 flex flex-col items-center gap-5">
        <div className="relative flex h-12 w-12 items-center justify-center">
          <div className="absolute inset-0 rounded-full border-2 border-zinc-200" />
          <div className="absolute inset-0 rounded-full border-2 border-t-accent-500 animate-spin" />
        </div>
        <div className="text-center">
          <p className="font-medium text-zinc-900 text-[14px]">
            {phase === "uploading" ? "Uploading..." : "Extracting fields with AI..."}
          </p>
          {phase === "extracting" && (
            <p className="mt-2 text-[12px] text-zinc-400">
              Reading every page. You can close this tab — the job will finish in the background.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
