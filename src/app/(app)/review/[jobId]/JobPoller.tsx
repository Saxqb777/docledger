"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/Spinner";

export function JobPoller({ jobId }: { jobId: string }) {
  const router = useRouter();

  useEffect(() => {
    const id = setInterval(async () => {
      const res = await fetch(`/api/jobs/${jobId}`);
      const job = await res.json();
      if (job.status === "done" || job.status === "failed") {
        clearInterval(id);
        router.refresh(); // triggers the server component to re-render
      }
    }, 1500);
    return () => clearInterval(id);
  }, [jobId, router]);

  return (
    <div className="flex items-center justify-center h-full">
      <div className="text-center max-w-sm p-8 flex flex-col items-center gap-5">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div className="absolute inset-0 rounded-full border-4 border-accent-200" />
          <div className="absolute inset-0 rounded-full border-4 border-t-accent-500 animate-spin" />
          <svg className="h-7 w-7 text-accent-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <div>
          <p className="font-semibold text-ink-900">Extracting fields with AI…</p>
          <p className="mt-2 text-sm text-ink-400">
            Reading every page of your document. You can close this tab — the job will finish and the record will be here when you return.
          </p>
        </div>
      </div>
    </div>
  );
}
