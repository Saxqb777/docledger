"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "", orgName: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function set(key: string) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Registration failed"); return; }
      router.push("/records");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-ink-900">Create account</h2>
        <p className="text-sm text-ink-400 mt-0.5">
          Already have one?{" "}
          <Link href="/login" className="text-accent-600 hover:underline">Sign in</Link>
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">
          {error}
        </div>
      )}

      <Input label="Your name" value={form.name} onChange={set("name")} required />
      <Input label="Email" type="email" value={form.email} onChange={set("email")} required autoComplete="email" />
      <Input label="Password" type="password" value={form.password} onChange={set("password")} required autoComplete="new-password" />
      <Input label="Organisation name" value={form.orgName} onChange={set("orgName")} required placeholder="Acme Corp" />

      <Button type="submit" loading={loading} className="w-full mt-1">
        Create account
      </Button>
    </form>
  );
}
