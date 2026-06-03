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
  cost_usd          DECIMAL(10,6) nullable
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

---

## Extraction Pipeline

```
1. Upload arrives → compute SHA-256
2. Check uploads(org_id, file_hash) — if exists, return existing record link
3. Store file via StorageProvider
4. Create Upload row + ExtractionJob(status=queued)
5. (inline in Phase 1, async worker in Phase 4)
6. Set job status=processing, started_at=now
7. Read file from storage, base64-encode for vision API
8. Call Anthropic with structured output prompt (JSON schema enforced)
9. Parse response → create/find RecordType → create Record + FieldValues
10. Set job status=done, completed_at=now, store raw_extraction + token counts
11. Write UsageEvent row
12. Return job.id to browser → browser polls /api/jobs/:id → redirects to review
```

### Extraction Prompt Strategy
- System prompt establishes the JSON output contract
- User prompt: "You are a document data extractor. Identify the document type and extract all meaningful structured fields. Return valid JSON matching the schema."
- Response schema enforced via Anthropic's `tool_use` / structured output
- Retries: 2 attempts with exponential backoff on API errors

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
