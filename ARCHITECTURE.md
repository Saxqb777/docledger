# DocLedger — Architecture Document

## Stack Rationale

| Concern | Choice | Why |
|---|---|---|
| Frontend + Backend | Next.js 15 App Router + API Routes | Single deploy unit, shared TypeScript types, no CORS setup, Railway-friendly |
| ORM + Migrations | Prisma | Battle-tested, excellent migration tooling, TypeScript-native, readable schema |
| Database | PostgreSQL | Required; Prisma migrations are SQL-based and inspectable |
| Auth | iron-session | Signed HTTP-only cookies, zero deps on an external auth service |
| File Storage | Local filesystem (abstracted) | Swap to S3 by implementing the `StorageProvider` interface |
| AI Extraction | Anthropic SDK (vision) | Specified; haiku default, sonnet via env var |
| Excel | SheetJS (`xlsx`) | Pure JS, runs in Node API routes, no native deps |
| Styling | Tailwind CSS v4 | Utility-first, consistent design tokens |

---

## Folder Structure

```
docledger/
├── SPEC.md
├── ARCHITECTURE.md
├── README.md
├── .env.example
├── prisma/
│   ├── schema.prisma          # Single source of truth for data model
│   ├── migrations/            # Auto-generated SQL migrations
│   └── seed.ts                # Demo data seeder
├── src/
│   ├── app/                   # Next.js App Router
│   │   ├── (auth)/            # Unauthenticated routes
│   │   │   ├── login/
│   │   │   └── register/
│   │   ├── (app)/             # Protected routes (layout checks session)
│   │   │   ├── layout.tsx     # Auth guard + nav shell
│   │   │   ├── upload/        # Upload screen
│   │   │   ├── review/[jobId]/ # Review screen
│   │   │   ├── records/       # Records table + single record
│   │   │   └── export/        # Export trigger page
│   │   ├── api/
│   │   │   ├── auth/          # login, logout, register
│   │   │   ├── uploads/       # POST file upload
│   │   │   ├── jobs/          # GET job status
│   │   │   ├── records/       # CRUD records
│   │   │   └── export/        # GET .xlsx
│   │   ├── layout.tsx
│   │   └── globals.css
│   │
│   ├── lib/                   # Pure utilities, no business logic
│   │   ├── db/
│   │   │   ├── client.ts      # Prisma singleton
│   │   │   └── tenant.ts      # org-scoped query helpers (forces org_id on every query)
│   │   ├── storage/
│   │   │   ├── types.ts       # StorageProvider interface
│   │   │   ├── local.ts       # LocalStorageProvider
│   │   │   └── index.ts       # Factory: reads STORAGE_PROVIDER env var
│   │   ├── extraction/
│   │   │   ├── client.ts      # Anthropic SDK wrapper
│   │   │   └── prompts.ts     # System + user prompts for extraction
│   │   ├── auth/
│   │   │   ├── session.ts     # iron-session helpers
│   │   │   └── password.ts    # bcrypt helpers
│   │   ├── excel/
│   │   │   └── export.ts      # SheetJS workbook builder
│   │   └── hash.ts            # SHA-256 file hashing
│   │
│   ├── services/              # Business logic; called by API routes
│   │   ├── uploads.service.ts
│   │   ├── extraction.service.ts
│   │   ├── records.service.ts
│   │   ├── record-types.service.ts
│   │   └── export.service.ts
│   │
│   ├── components/
│   │   ├── ui/                # Headless base components (Button, Input, Badge, etc.)
│   │   ├── upload/
│   │   │   ├── DropZone.tsx
│   │   │   └── ExtractingLoader.tsx
│   │   ├── review/
│   │   │   ├── ReviewPane.tsx
│   │   │   ├── FieldList.tsx
│   │   │   ├── FieldRow.tsx
│   │   │   └── DocViewer.tsx  # PDF iframe / <img> for images
│   │   ├── records/
│   │   │   ├── RecordsTable.tsx
│   │   │   └── RecordFilters.tsx
│   │   └── layout/
│   │       └── Navbar.tsx
│   │
│   └── types/
│       ├── api.ts             # API request/response shapes
│       └── domain.ts          # Domain types (shared with DB layer)
│
└── tests/
    ├── extraction/
    │   └── schema.test.ts     # Unit tests for extraction output validation
    └── services/
        └── records.test.ts
```

---

## Data Model

Full ERD in Prisma notation; see `prisma/schema.prisma` for the authoritative source.

### Core Tables

```
orgs
  id            UUID  PK
  name          TEXT  NOT NULL
  slug          TEXT  UNIQUE
  created_at    TIMESTAMP
  updated_at    TIMESTAMP
  deleted_at    TIMESTAMP  nullable  (soft delete)

users
  id            UUID  PK
  org_id        UUID  FK → orgs
  email         TEXT  UNIQUE
  password_hash TEXT
  name          TEXT  nullable
  role          ENUM  (admin | member)  DEFAULT member
  created_at / updated_at / deleted_at
  created_by / updated_by  (self-referential FKs, nullable)

sessions  (iron-session uses cookies, but we log them for audit)
  id            UUID  PK
  user_id       UUID  FK → users
  token_hash    TEXT  UNIQUE
  expires_at    TIMESTAMP
  created_at    TIMESTAMP

record_types
  id            UUID  PK
  org_id        UUID  FK → orgs
  name          TEXT  (e.g. "Invoice")
  description   TEXT  nullable
  version       INT   DEFAULT 1          ← schema versioning
  is_active     BOOL  DEFAULT true
  created_at / updated_at / deleted_at
  created_by / updated_by

fields  (belong to a specific record_type + version)
  id                   UUID  PK
  org_id               UUID  FK → orgs
  record_type_id       UUID  FK → record_types
  record_type_version  INT                ← which schema version this field is part of
  name                 TEXT  (machine key, e.g. "invoice_total")
  label                TEXT  (display, e.g. "Invoice Total")
  field_type           ENUM  (text | number | money | date | boolean | array)
  is_required          BOOL  DEFAULT false
  display_order        INT   DEFAULT 0
  created_at / deleted_at / created_by

uploads
  id               UUID  PK
  org_id           UUID  FK → orgs
  original_name    TEXT
  mime_type        TEXT
  file_size        INT
  file_hash        TEXT  (SHA-256; indexed for dup detection)
  storage_path     TEXT
  storage_provider ENUM  (local | s3)
  created_at
  created_by       UUID  FK → users

extraction_jobs                                     ← extraction-as-a-job
  id                UUID  PK
  org_id            UUID  FK → orgs
  upload_id         UUID  FK → uploads
  status            ENUM  (queued | processing | done | failed)
  model_used        TEXT  (e.g. "claude-haiku-4-5-20251001")
  detected_doc_type TEXT  nullable
  raw_extraction    JSONB nullable       ← full AI response preserved
  input_tokens      INT   nullable
  output_tokens     INT   nullable
  error_message     TEXT  nullable
  started_at        TIMESTAMP nullable
  completed_at      TIMESTAMP nullable
  created_at
  created_by        UUID  FK → users

records
  id                   UUID  PK
  org_id               UUID  FK → orgs
  upload_id            UUID  FK → uploads
  record_type_id       UUID  FK → record_types
  record_type_version  INT                ← snapshot of schema version used
  extraction_job_id    UUID  nullable FK → extraction_jobs
  parent_record_id     UUID  nullable FK → records   (multi-doc PDFs)
  title                TEXT  (auto-generated from AI)
  status               ENUM  (draft | review | confirmed)  DEFAULT review
  created_at / updated_at / deleted_at
  created_by / updated_by

field_values                                        ← dual-value storage
  id               UUID  PK
  org_id           UUID  FK → orgs
  record_id        UUID  FK → records
  field_id         UUID  FK → fields
  -- Money type (stored as structured pair, default AED)
  ai_amount        DECIMAL(20,4) nullable
  ai_currency      CHAR(3)       nullable
  user_amount      DECIMAL(20,4) nullable
  user_currency    CHAR(3)       nullable
  -- All other types
  ai_value         TEXT  nullable
  user_value       TEXT  nullable
  -- Audit
  was_edited       BOOL  DEFAULT false   ← Phase 3 correction learning
  confidence_score FLOAT nullable        ← slot ready; Phase 3 displays it
  created_at / updated_at
  created_by / updated_by

usage_events                                        ← billing table (Phase 6 reads this)
  id                UUID  PK
  org_id            UUID  FK → orgs
  extraction_job_id UUID  FK → extraction_jobs
  model_used        TEXT
  input_tokens      INT
  output_tokens     INT
  cost_usd          DECIMAL(10,6) nullable    ← estimated, from pricing.ts
  cost_aed          DECIMAL(10,6) nullable    ← cost_usd * USD_TO_AED (Fix #4)
  created_at
  created_by        UUID  FK → users
```

### Key Indexes
- `users(org_id, email)`
- `uploads(org_id, file_hash)` — duplicate detection
- `extraction_jobs(org_id, status)` — job queue polling
- `records(org_id, status, created_at)` — table view
- `field_values(record_id)` — record detail
- `usage_events(org_id, created_at)` — billing aggregation

---

## Request Flow

```
Browser
  │
  ├─ POST /api/uploads          → uploads.service: hash, store, create Upload row
  │       └─ triggers           → extraction.service: create ExtractionJob (queued)
  │                               → call Anthropic API
  │                               → update job (done/failed), write usage_event
  │                               → create Record + FieldValues (ai_value populated)
  │
  ├─ GET  /api/jobs/:id         → poll status (used by Review page to know when ready)
  │
  ├─ GET  /review/:jobId        → Review page fetches job → record → fields
  │
  ├─ PUT  /api/records/:id      → records.service: update user_value, set was_edited=true
  │
  ├─ GET  /api/records          → records.service: tenant-scoped, paginated, filtered
  │
  └─ GET  /api/export           → export.service: build XLSX, stream as download
```

---

## Tenant Isolation Strategy

Every DB call goes through `lib/db/tenant.ts` which wraps Prisma:

```typescript
// Every query is automatically scoped
const db = getTenantClient(orgId);
db.records.findMany({ where: { status: 'confirmed' } });
// ^ becomes: WHERE org_id = $orgId AND status = 'confirmed'
```

This is enforced at compile-time: route handlers receive `orgId` from the session
and pass it to service functions which accept a `TenantContext`. Direct `prisma.*`
calls in route handlers are lint-banned (ESLint rule in Phase 2; convention in Phase 1).

---

## Storage Abstraction

```typescript
interface StorageProvider {
  put(key: string, buffer: Buffer, mimeType: string): Promise<string>; // returns path
  get(path: string): Promise<Buffer>;
  getSignedUrl(path: string, expiresIn: number): Promise<string>;
  delete(path: string): Promise<void>;
}
```

`STORAGE_PROVIDER=local` → `LocalStorageProvider` writes to `STORAGE_LOCAL_PATH`.
`STORAGE_PROVIDER=s3` → `S3StorageProvider` (Phase 2) reads `AWS_*` env vars.

**Security (Fix #5):** `STORAGE_LOCAL_PATH` defaults to `./uploads` at the repo
root — deliberately **outside** Next.js's `public/` web root, so no uploaded PDF
is ever served statically/unauthenticated. The only way to read a file back is
`GET /api/uploads/:id/file`, which (a) requires a valid session and (b) checks
the upload's `org_id` matches the caller's org before streaming bytes. Stored
keys are randomized (`<uuid>.<ext>`), never the user-supplied filename, to avoid
path traversal. File type is validated by **magic-byte sniffing (`file-type`)**,
not the extension, before the file is written.

---

## Extraction Pipeline

```
1. Upload arrives → read into Buffer (never touches disk before validation)
2. SECURITY: detect true MIME from magic bytes (file-type), not extension.
   Reject anything not in { application/pdf, image/png, image/jpeg, image/webp }.
3. GUARDRAIL: enforce MAX_FILE_SIZE_MB. For PDFs, read page count with pdf-lib
   and enforce MAX_PDF_PAGES *before* spending a single token.
4. Compute SHA-256. Check uploads(org_id, file_hash):
   - if a non-deleted upload exists → return { duplicate: true, recordId } and
     SKIP the API call entirely (no re-charge).
5. Store file via StorageProvider (outside the public web root — see Storage).
6. Create Upload row + ExtractionJob(status=queued).
7. Return { jobId } to the browser IMMEDIATELY. Extraction runs detached from
   the request (see "Job Survives Refresh").
8. Worker: set job status=processing, started_at=now.
9. Build the content blocks (see "PDF & Image Handling").
10. Call Anthropic with a forced tool call (structured output) + Zod validation
    + repair retry (see "Structured Output").
11. On success: create/find RecordType → create Record + FieldValues
    (ai_value / ai_amount+ai_currency populated; user_* left null).
12. Set job status=done, completed_at=now, store raw_extraction + token counts.
13. Write UsageEvent row with token counts AND estimated cost in USD + AED.
14. On any failure: job status=failed, error_message set. Browser shows Retry.
```

### PDF & Image Handling  (Fix #1 — the thing that silently breaks)

The Anthropic Messages API accepts **two relevant content-block kinds**:
`image` (base64 PNG/JPEG/WEBP/GIF) and `document` (base64 application/pdf).

**Decision: we send PDFs as native `document` blocks, not hand-rasterized images.**

Rationale — this is the *robust* mechanism for multi-page docs:
- A `document` block of type `application/pdf` is processed by Claude page-by-page
  internally: each page is rendered to an image **and** its text layer is read.
  This is strictly better than us rasterizing, because we'd lose the text layer
  and depend on a native rendering binary (GraphicsMagick / Poppler / canvas)
  that is exactly the kind of thing that breaks on a clean Railway/Nixpacks box.
- Multi-page is handled automatically: a 3-page (or 50-page) PDF is one
  `document` block; Claude sees every page in order. No client-side page loop,
  no image stitching, no DPI guesswork.

So the content array we send is:

```
PDF:    [ { type: "document", source: { type: "base64",
            media_type: "application/pdf", data: <b64> } },
          { type: "text", text: <extraction instructions> } ]

Image:  [ { type: "image", source: { type: "base64",
            media_type: <detected>, data: <b64> } },
          { type: "text", text: <extraction instructions> } ]
```

We still parse the PDF locally with **pdf-lib** (pure JS, no native deps) for ONE
reason: to read `getPageCount()` and enforce `MAX_PDF_PAGES` *before* the API
call. pdf-lib never rasterizes, so there is no fragile binary in the path.

> If a future doc type ever needs true rasterization (e.g. a scanned image-only
> PDF that should be downsized to cut image tokens), that becomes a pluggable
> pre-processor behind the same `buildContent()` function — not a rewrite.

The **demo sample is a 3-page invoice PDF** so this multi-page path is exercised
on `npm run seed` / the first "Process sample" click.

### Structured Output  (Fix #2 — guaranteed-valid, not "parse the reply")

We never `JSON.parse()` free-form model prose. Instead:

1. Define an Anthropic **tool** `propose_record_schema` whose `input_schema`
   (JSON Schema) is the contract: `{ doc_type, title, fields: [ { key, label,
   field_type, value | {amount,currency}, confidence } ] }`.
2. Call with `tool_choice: { type: "tool", name: "propose_record_schema" }` so
   the model is *forced* to emit a `tool_use` block matching the schema.
3. Pull `tool_use.input` and validate it with a **Zod** schema (second belt —
   guards against schema drift and impossible enum values).
4. **Repair retry:** if there's no `tool_use` block, or Zod rejects it, retry up
   to 2 times, feeding the validation error back in a `tool_result` so the model
   self-corrects. After the final failed attempt → job `failed` with a clear
   message; the user can still add fields manually on the review screen.

`zod-to-json-schema` keeps the tool's JSON Schema and the Zod validator generated
from a single source so they can never drift apart.

### Job Survives Refresh  (Fix #3 — async means async)

Phase 1 runs the worker **in-process but detached from the HTTP request**:

- `POST /api/uploads` creates the job, then calls `runExtraction(jobId)` WITHOUT
  `await`-ing it, and returns `{ jobId }` right away.
- We deploy as a long-running Node server (`node server.js`, not serverless), so
  a detached promise keeps running after the response is sent and after the
  browser tab closes. State lives in `extraction_jobs.status`, not in the request.
- The review screen at `/review/:jobId` **polls `GET /api/jobs/:jobId`** every
  ~1.5s until `done` or `failed`. Close the tab mid-extraction → the worker still
  finishes → reopen `/review/:jobId` (or find it in Records) and it's complete.
- **Crash recovery:** a job left in `processing` past `EXTRACTION_TIMEOUT_MS` is
  shown as stale with a Retry action (full async worker + auto-recovery is
  Phase 4; the status column + retry path are already here).

### Cost Guardrail  (Fix #4 — a 200-page PDF can't quietly burn money)

- **Hard caps (env vars), enforced before any token is spent:**
  `MAX_FILE_SIZE_MB` (default 20) and `MAX_PDF_PAGES` (default 15). Oversized
  files / page counts are rejected at upload with a clear error.
- **Every extraction writes a `usage_events` row** with `input_tokens`,
  `output_tokens`, `model_used`, and **estimated cost in BOTH `cost_usd` and
  `cost_aed`** (USD→AED at a configurable `USD_TO_AED` rate, default 3.6725).
  Per-model prices live in `lib/extraction/pricing.ts` as clearly-labelled,
  configurable estimates. Phase 6 billing = `SUM(cost_aed) GROUP BY org_id`.

### Extraction Prompt Strategy
- System prompt: role = precise document-data extractor; rules for choosing
  `field_type`, always emitting `{amount,currency}` for money (default AED),
  and emitting a `confidence` in [0,1] per field.
- The structured tool (above) is the output contract — not prose.
- Retries: 2 attempts with exponential backoff on transient API errors, separate
  from the schema-repair retries.

---

## Forward-Compatibility Decisions

These are implemented now so later phases are incremental, not rewrites:

| Decision | Implemented as | Unlocks |
|---|---|---|
| Schema versioning | `record_type_version` on `records` + `fields` | Phase 2: schema evolution without breaking existing records |
| Dual value storage | `ai_value` + `user_value` + `was_edited` on `field_values` | Phase 3: audit log, correction learning |
| Confidence slot | `confidence_score` FLOAT nullable on `field_values` | Phase 3: display confidence, flag low-confidence fields |
| Money as struct | `ai_amount + ai_currency` / `user_amount + user_currency` | Phase 4: multi-currency reports without migration |
| File hash on upload | `file_hash` on `uploads` | Phase 3: duplicate detection, skip re-extraction |
| Extraction as job | `ExtractionJob` with status enum | Phase 4: bulk upload queue reuses same model |
| Usage event log | `usage_events` table | Phase 6: billing is just `SUM(tokens) GROUP BY org_id` |
| Soft delete + audit cols | `deleted_at`, `created_by`, `updated_by` everywhere | Phase 3: audit trail for free |
| Tenant-scoped data access | `getTenantClient(orgId)` wrapper | Phase 2: multi-tenancy can't leak by accident |
| Internal service layer | `services/` consumed by API routes | Phase 6: public API routes call the same services |

---

## Build Sequence (Vertical Slices)

1. **Scaffold** — Next.js project, Prisma schema, env config, Tailwind
2. **Auth slice** — register, login, session, protected route layout
3. **Upload + Storage slice** — file upload API, local storage, hash, Upload row
4. **Extraction slice** — ExtractionJob, Anthropic call, FieldValues created
5. **Review UI** — split-pane, field editor, keyboard nav, save endpoint
6. **Records table** — paginated list, search, filters, sortable columns
7. **Export** — SheetJS XLSX download
8. **Seed + polish** — seed script, error states, loading skeletons
9. **Tests** — extraction schema validation, records service unit tests

---

## Deployment (Railway)

- Single Next.js service
- `railway.toml` in repo root with `[build] nixpacksBuildCommand = "npx prisma generate && npm run build"`
- `Procfile`: `web: npx prisma migrate deploy && node server.js`
- PostgreSQL plugin provisioned separately; `DATABASE_URL` injected automatically
- `ANTHROPIC_API_KEY` set as Railway secret
- Uploads stored in Railway ephemeral disk in Phase 1 (a `railway.toml` volume mount)
