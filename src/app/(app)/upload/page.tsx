import { DropZone } from "@/components/upload/DropZone";

export const metadata = { title: "Upload — DocLedger" };

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-12 flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold text-ink-900">Upload a document</h1>
        <p className="mt-1 text-sm text-ink-400">
          AI will read every page, detect the document type, and propose a field schema. You review and correct before saving.
        </p>
      </div>
      <DropZone samplePath="/sample-invoice.pdf" />
    </div>
  );
}
