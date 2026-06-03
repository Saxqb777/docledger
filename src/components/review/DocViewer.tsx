"use client";

interface DocViewerProps {
  uploadId: string;
  mimeType: string;
  originalName: string;
}

export function DocViewer({ uploadId, mimeType, originalName }: DocViewerProps) {
  const src = `/api/uploads/${uploadId}/file`;

  if (mimeType === "application/pdf") {
    return (
      <iframe
        src={src}
        title={originalName}
        className="w-full h-full rounded-lg border border-ink-200"
        style={{ minHeight: "600px" }}
      />
    );
  }

  return (
    <div className="flex items-center justify-center h-full p-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={originalName}
        className="max-w-full max-h-full object-contain rounded-lg shadow-sm"
      />
    </div>
  );
}
