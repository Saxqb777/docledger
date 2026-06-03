"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clsx } from "clsx";

const navLinks = [
  { href: "/records", label: "Records" },
  { href: "/upload", label: "Upload" },
];

export function Navbar({ email }: { email: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  return (
    <header className="h-14 bg-white border-b border-ink-200 flex items-center px-6 gap-6 shrink-0">
      <Link href="/records" className="flex items-center gap-2 mr-2">
        <div className="h-6 w-6 rounded-md bg-accent-500" />
        <span className="font-semibold text-sm tracking-tight text-ink-900">DocLedger</span>
      </Link>

      <nav className="flex items-center gap-1 flex-1">
        {navLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={clsx(
              "px-3 py-1.5 rounded-md text-sm transition-colors",
              pathname.startsWith(link.href)
                ? "bg-accent-50 text-accent-700 font-medium"
                : "text-ink-500 hover:text-ink-900 hover:bg-ink-100",
            )}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-3">
        <span className="text-xs text-ink-400 hidden sm:block">{email}</span>
        <button
          onClick={handleLogout}
          className="text-xs text-ink-500 hover:text-ink-800 transition-colors"
        >
          Sign out
        </button>
      </div>
    </header>
  );
}
