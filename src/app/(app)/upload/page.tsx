import { DropZone } from "@/components/upload/DropZone";

export const metadata = { title: "Upload — DocLedger" };

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-2xl px-8 py-10 flex flex-col gap-8">
      <div>
        <h1 className="text-[16px] font-semibold text-zinc-900">Upload a document</h1>
        <p className="mt-1 text-[13px] text-zinc-500">
          AI will classify the document type, extract all fields, and run validation checks. Review and confirm before saving.
        </p>
      </div>
      <DropZone samplePath="/sample-invoice.pdf" />
    </div>
  );
}
