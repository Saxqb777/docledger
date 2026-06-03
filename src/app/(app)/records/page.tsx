import { Suspense } from "react";
import { RecordsTable } from "@/components/records/RecordsTable";
import { Spinner } from "@/components/ui/Spinner";

export const metadata = { title: "Records — DocLedger" };

export default function RecordsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-ink-900">Records</h1>
        <p className="mt-1 text-sm text-ink-400">All your processed documents in one place.</p>
      </div>
      <Suspense fallback={<div className="flex justify-center py-16"><Spinner className="text-accent-500" /></div>}>
        <RecordsTable />
      </Suspense>
    </div>
  );
}
