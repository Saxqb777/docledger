import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col">
      <header className="px-6 py-5 flex items-center justify-between border-b border-ink-200 bg-white">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-accent-500" />
          <span className="font-semibold tracking-tight text-ink-900">
            DocLedger
          </span>
        </div>
        <nav className="flex items-center gap-3 text-sm">
          <Link
            href="/login"
            className="px-3 py-1.5 rounded-md text-ink-700 hover:text-ink-900"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="px-3 py-1.5 rounded-md bg-accent-500 text-white font-medium hover:bg-accent-600 transition-colors"
          >
            Get started
          </Link>
        </nav>
      </header>

      <section className="flex-1 flex items-center">
        <div className="mx-auto max-w-3xl px-6 py-24 text-center">
          <p className="text-sm font-medium text-accent-600 mb-4">
            Phase 1 · The Magic Loop
          </p>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-ink-900 leading-[1.1]">
            Turn messy PDFs into clean, structured records.
          </h1>
          <p className="mt-6 text-lg text-ink-500 max-w-xl mx-auto">
            Upload a document, let AI propose the fields, correct anything that&apos;s
            off, and export the whole ledger to Excel.
          </p>
          <div className="mt-10 flex items-center justify-center gap-3">
            <Link
              href="/register"
              className="px-5 py-2.5 rounded-lg bg-accent-500 text-white font-medium hover:bg-accent-600 transition-colors"
            >
              Create an account
            </Link>
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-lg border border-ink-200 bg-white text-ink-700 font-medium hover:bg-ink-50 transition-colors"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
