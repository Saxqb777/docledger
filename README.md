# DocLedger

Turn messy PDFs into clean, structured, searchable records — AI proposes the
fields, a human verifies, and the whole ledger exports to Excel.

> **Phase 1 — The Magic Loop.** Upload a PDF → AI auto-proposes a field schema →
> review & correct → save as a structured record → view in a table → export to
> Excel. Architected so Phase 2–6 (multi-tenancy, dashboards, billing, API) slot
> in without a rewrite.

See **[SPEC.md](./SPEC.md)** for the product spec and **[ARCHITECTURE.md](./ARCHITECTURE.md)**
for the data model and the forward-compatibility decisions.

---

## Stack

- **Next.js 15 (App Router) + TypeScript** — frontend and API routes in one deploy unit
- **PostgreSQL + Prisma** — migrations and a versioned, multi-tenant schema
- **Anthropic Claude (vision)** — `claude-haiku-4-5` by default, `claude-sonnet-4-6` via env
- **iron-session** — email/password auth via signed HTTP-only cookies
- **exceljs** — `.xlsx` export with a frozen header row
- **Tailwind CSS v4** — sky accent, intentional typography

> **Note on the Excel library:** the spec suggested SheetJS. The npm-published
> SheetJS (`xlsx@0.18.5`) carries an unfixable critical advisory and the patched
> build is only on SheetJS's own CDN (blocked in some networks). We use
> **exceljs** instead — same category (pure-JS Node Excel writer), actively
> maintained, with first-class frozen-pane and column-width support.

---

## Prerequisites

- Node.js 20+ (tested on 22)
- A PostgreSQL 14+ database
- An Anthropic API key

---

## Setup & Run (local)

```bash
# 1. Install
npm install

# 2. Configure — copy the example and fill in your secrets
cp .env.example .env
#   - set ANTHROPIC_API_KEY to a real key
#   - set DATABASE_URL to your Postgres
#   - set SESSION_SECRET to 32+ random chars (openssl rand -base64 32)

# 3. Create the database schema
npx prisma migrate dev

# 4. Seed demo data + generate the sample PDF      (slice 8)
npm run make:sample        # writes samples/sample-invoice.pdf (3-page invoice)
npm run seed               # demo org + user + record types + example records

# 5. Run
npm run dev                # http://localhost:3000
```

**Demo login:** `admin@docledger.dev` / `demo1234`

---

## Environment variables

All secrets come from env vars — nothing is hardcoded. See `.env.example` for the
full list. Highlights:

| Var | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Claude API key (required) |
| `EXTRACTION_MODEL` | `claude-haiku-4-5` (default) or `claude-sonnet-4-6` |
| `MAX_FILE_SIZE_MB`, `MAX_PDF_PAGES` | Cost guardrails — enforced before any token is spent |
| `USD_TO_AED` | Rate for estimated cost stored in AED |
| `STORAGE_LOCAL_PATH` | Upload dir, **outside** the public web root |

---

## Testing

```bash
npm run test        # unit tests on the extract-to-schema logic
npm run typecheck   # tsc --noEmit
```

---

## Deploy (Railway)

This is a single Next.js service (not a monorepo — no root-directory config needed).

1. Create a Railway project and add the **PostgreSQL** plugin (`DATABASE_URL`
   is injected automatically).
2. Add secrets: `ANTHROPIC_API_KEY`, `SESSION_SECRET`, and any guardrail overrides.
3. Railway runs `npm run build` (which runs `prisma generate`). Set the start
   command to `npx prisma migrate deploy && npm run start` so migrations apply
   on deploy.
4. Uploads use Railway's disk in Phase 1; attach a volume for persistence.
   Phase 2 swaps `STORAGE_PROVIDER=s3` with zero code changes elsewhere.

---

## Security notes

- `npm audit`: **0 critical / 0 high.** A few moderate advisories remain in
  transitive build/dev dependencies (PostCSS via Next, uuid via exceljs,
  file-type's ASF parser path we never reach). Tracked, not blocking Phase 1.
- Uploaded files are stored outside the public web root and served only through
  an authenticated, org-scoped route.

---

## Build progress (Phase 1 slices)

- [x] **0. Plan** — SPEC.md, ARCHITECTURE.md, final Prisma schema
- [x] **1. Scaffold** — Next.js + Prisma + Tailwind, env validation, initial migration
- [ ] 2. Auth — register, login, session, protected layout
- [ ] 3. Upload + storage — validated upload, hashing, local storage provider
- [ ] 4. Extraction — async job, Claude vision (native PDF), structured output + Zod
- [ ] 5. Review UI — split-pane, field editor, keyboard nav, Save & Next
- [ ] 6. Records table — search, sort, filter, reopen
- [ ] 7. Excel export — frozen header `.xlsx`
- [ ] 8. Seed + sample PDF + polish
- [ ] 9. Tests
