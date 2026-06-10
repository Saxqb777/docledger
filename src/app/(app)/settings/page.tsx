import { requireAuth } from "@/lib/auth/session";
import { getOrgSettings, ORG_SETTING_KEYS } from "@/services/org-settings.service";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export default async function SettingsPage() {
  const auth = await requireAuth();
  const ctx = { orgId: auth.orgId, userId: auth.userId };
  const settings = await getOrgSettings(ctx);

  const threshold = settings[ORG_SETTING_KEYS.AUTO_APPROVE_THRESHOLD] ?? "0.95";

  async function saveSettings(formData: FormData) {
    "use server";
    const { requireAuth: ra } = await import("@/lib/auth/session");
    const { setOrgSetting, ORG_SETTING_KEYS: K } = await import("@/services/org-settings.service");
    const auth2 = await ra();
    const ctx2 = { orgId: auth2.orgId, userId: auth2.userId };
    const val = formData.get("auto_approve_threshold") as string;
    const num = parseFloat(val);
    if (!isNaN(num) && num >= 0 && num <= 1) {
      await setOrgSetting(ctx2, K.AUTO_APPROVE_THRESHOLD, num.toString());
    }
    revalidatePath("/settings");
    redirect("/settings");
  }

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <div className="mb-6">
        <h1 className="text-[16px] font-semibold text-zinc-900">Settings</h1>
        <p className="text-zinc-500 text-[13px] mt-1">Organisation-level configuration.</p>
      </div>

      <div className="bg-white border border-zinc-200 rounded p-6">
        <h2 className="text-[14px] font-medium text-zinc-900 mb-4">Auto-Approval</h2>
        <form action={saveSettings} className="space-y-4">
          <div>
            <label className="block text-[13px] font-medium text-zinc-700 mb-1.5">
              Confidence threshold
            </label>
            <p className="text-[12px] text-zinc-500 mb-2">
              Records where all field confidence scores meet or exceed this threshold,
              and have no error flags, will be auto-approved. Range: 0.0–1.0 (default 0.95).
            </p>
            <input
              type="number"
              name="auto_approve_threshold"
              defaultValue={threshold}
              min="0"
              max="1"
              step="0.01"
              className="w-32 px-3 py-1.5 text-[13px] border border-zinc-200 rounded focus:outline-none focus:border-accent-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded bg-accent-600 text-white text-[13px] font-medium hover:bg-accent-700 transition-colors"
          >
            Save
          </button>
        </form>
      </div>
    </div>
  );
}
