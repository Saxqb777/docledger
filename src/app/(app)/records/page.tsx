import { Suspense } from "react";
import { RecordsTable } from "@/components/records/RecordsTable";

export const metadata = { title: "Records — DocLedger" };

export default function RecordsPage() {
  return (
    <div className="px-8 py-8 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-[16px] font-semibold text-zinc-900">Records</h1>
        <p className="mt-1 text-[13px] text-zinc-500">All processed documents.</p>
      </div>
      <Suspense fallback={<div className="py-16 text-center text-zinc-400 text-[13px]">Loading...</div>}>
        <RecordsTable />
      </Suspense>
    </div>
  );
}
