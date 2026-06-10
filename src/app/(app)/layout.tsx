import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { Sidebar } from "@/components/layout/Sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session.userId) redirect("/login");

  return (
    <div className="flex h-screen">
      <Sidebar email={session.email ?? ""} />
      <main className="flex-1 ml-[220px] overflow-auto">{children}</main>
    </div>
  );
}
