"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clsx } from "clsx";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/queue", label: "Queue" },
  { href: "/records", label: "Records" },
  { href: "/record-types", label: "Document Types" },
  { href: "/settings", label: "Settings" },
];

export function Sidebar({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  function isActive(link: { href: string; exact?: boolean }) {
    if (link.exact) return pathname === link.href;
    return pathname.startsWith(link.href);
  }

  return (
    <aside className="w-[220px] shrink-0 flex flex-col bg-zinc-900 h-screen fixed left-0 top-0 z-40">
      {/* Logo */}
      <div className="h-14 flex items-center px-5 border-b border-zinc-800 shrink-0">
        <Link href="/dashboard" className="flex items-center gap-2">
          <div className="h-5 w-5 rounded bg-accent-600 shrink-0" />
          <span className="text-white font-semibold text-[13px] tracking-tight">DocLedger</span>
        </Link>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-3 flex flex-col gap-0.5 overflow-y-auto">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={clsx(
              "flex items-center px-3 h-8 rounded text-[13px] transition-colors",
              isActive(link)
                ? "bg-zinc-800 text-white font-medium"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800",
            )}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-zinc-800 shrink-0">
        <p className="text-zinc-500 text-[11px] truncate mb-1">{email}</p>
        <button
          onClick={handleLogout}
          className="text-[12px] text-zinc-500 hover:text-zinc-200 transition-colors"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
