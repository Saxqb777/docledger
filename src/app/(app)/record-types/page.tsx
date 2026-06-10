import { requireAuth } from "@/lib/auth/session";
import { listRecordTypes } from "@/services/record-types.service";
import Link from "next/link";
import { clsx } from "clsx";

export default async function RecordTypesPage() {
  const auth = await requireAuth();
  const types = await listRecordTypes({ orgId: auth.orgId, userId: auth.userId });

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="text-[16px] font-semibold text-zinc-900">Document Types</h1>
        <p className="text-zinc-500 text-[13px] mt-1">
          Record types are created automatically during document classification.
          Draft types were created with low confidence and may need review.
        </p>
      </div>

      <div className="bg-white border border-zinc-200 rounded overflow-hidden">
        {types.length === 0 ? (
          <div className="py-12 text-center text-zinc-400 text-[13px]">
            No document types yet. Upload a document to get started.
          </div>
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50">
                <th className="text-left font-medium text-zinc-500 px-4 py-2.5">Name</th>
                <th className="text-left font-medium text-zinc-500 px-4 py-2.5">Status</th>
                <th className="text-left font-medium text-zinc-500 px-4 py-2.5">Version</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {types.map((rt) => (
                <tr key={rt.id} className="border-b border-zinc-100 last:border-0 h-9">
                  <td className="px-4 py-0 font-medium text-zinc-900">{rt.name}</td>
                  <td className="px-4 py-0">
                    <span
                      className={clsx(
                        "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium",
                        rt.status === "draft"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-zinc-100 text-zinc-600",
                      )}
                    >
                      {rt.status}
                    </span>
                  </td>
                  <td className="px-4 py-0 text-zinc-500 font-mono">v{rt.version}</td>
                  <td className="px-4 py-0 text-right">
                    {rt.status === "draft" && (
                      <ActivateButton id={rt.id} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ActivateButton({ id }: { id: string }) {
  return (
    <form
      action={async () => {
        "use server";
        const { requireAuth: ra } = await import("@/lib/auth/session");
        const { activateRecordType } = await import("@/services/record-types.service");
        const auth = await ra();
        await activateRecordType({ orgId: auth.orgId, userId: auth.userId }, id);
      }}
    >
      <button
        type="submit"
        className="text-[12px] text-accent-600 hover:text-accent-700 font-medium"
      >
        Activate
      </button>
    </form>
  );
}
