import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { Navbar } from "@/components/layout/Navbar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session.userId) redirect("/login");

  return (
    <div className="flex flex-col h-screen">
      <Navbar email={session.email ?? ""} />
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
