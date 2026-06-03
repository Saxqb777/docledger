# DocLedger — Phase 1 Product Spec

## What We're Building

A web app that turns messy PDFs (invoices, receipts, contracts, etc.) into structured, searchable records — using Claude's vision API to auto-extract fields, letting a human verify and correct them, then exporting clean Excel files.

Phase 1 proves the "magic loop" end-to-end: upload → AI extract → human review → save → table view → export.

---

## Phase 1 Feature List

### 1. Upload
- Drag-and-drop zone accepting PDF and image files (PNG, JPG, WEBP)
- Client-side hint + **authoritative server-side validation**: true file type by
  magic bytes (not extension), `MAX_FILE_SIZE_MB` cap, and `MAX_PDF_PAGES` cap
  (page count read with pdf-lib before any token is spent)
- Files stored **outside the public web root**; only readable via an
  authenticated, org-scoped streaming route
- SHA-256 content hash computed on upload — duplicate uploads skip the API call
  entirely (no re-charge) and offer to open the existing record
- "Extracting…" state with a purposeful loader while the AI works
- Error states: bad/oversized/too-many-pages file, API failure, empty extraction

### 2. AI Extraction
- Document sent to Anthropic Claude API (vision)
- Model: **claude-haiku-4-5** by default; switch to **claude-sonnet-4-6** via `EXTRACTION_MODEL` env var for harder docs
- AI auto-detects document type (invoice, receipt, contract, etc.) and proposes sensible fields
- **Multi-page PDFs** are sent as a native `document` content block (Claude reads
  every page's image + text); images sent as `image` blocks. No fragile local
  rasterization. Demo includes a real **3-page** invoice PDF.
- **Structured output via forced tool call** (not free-form JSON parsing),
  validated with **Zod**, with a self-correcting repair retry on malformed output
- Returns: `{ doc_type, title, fields: [ { key, label, field_type, value | {amount,currency}, confidence } ] }`
- Extraction modelled as a job (`ExtractionJob`) with `status: queued | processing | done | failed`,
  **detached from the HTTP request** so it survives a tab close / refresh; review screen polls status
- Full raw AI response stored; token counts + **estimated cost in USD and AED**
  written to `usage_events`, one row per extraction

### 3. Review Screen
- Split-pane: original document (PDF viewer or image) on the left; extracted fields on the right
- Field editor: inline edit, rename, add field, remove field
- Tab / Shift-Tab keyboard navigation between fields
- "Save & Next" to chain through a queue of pending docs
- Keyboard shortcut: `Cmd/Ctrl + Enter` = save
- Record type auto-suggested from AI's `doc_type`; user can override with a dropdown
- Status indicator per record: Draft → Review → Confirmed

### 4. Records Table
- Sortable columns: title, doc type, date, status, created at
- Global text search across title and extracted field values
- Filters: status, record type, date range
- Click any row to reopen the review screen with the original PDF
- Soft-deleted records hidden by default; no hard deletes

### 5. Excel Export
- "Export" button on records table: exports current filtered/sorted view
- Output: clean `.xlsx` with frozen header row, auto-column widths
- Each field becomes a column; monetary fields exported as `amount (currency)` pairs
- Includes metadata columns: record ID, doc type, status, created at

### 6. Auth
- Email + password registration and login
- Sessions via signed HTTP-only cookies (iron-session)
- Every request authenticated and org-scoped
- Phase 1 ships with a single default org; multi-tenancy ready by schema design

---

## Out of Scope for Phase 1
- Multi-org / tenant management UI
- Role-based permissions (schema has a `role` column; enforcement is Phase 2)
- Bulk upload queues
- Public API
- Dashboards and analytics
- Webhook notifications
- Payment / subscription

---

## Error States
| Scenario | Behaviour |
|---|---|
| PDF has no text / blank pages | Extraction returns an empty fields array; user sees a "No fields extracted" warning and can add manually |
| Anthropic API down | Job fails with `status: failed`; user sees retry button |
| File too large | Client-side rejection before upload |
| Duplicate file (same hash) | Server warns user; offers to open the existing record instead |
| Session expired | Redirect to login; returns to original URL after re-auth |

---

## UX Notes
- Accent color: `#0EA5E9` (sky-500) — professional, not the default indigo/purple
- Font: Inter (system fallback)
- No heavy animations in Phase 1; smooth transitions are fine
- All destructive actions require confirmation
- Loading skeletons on the records table

---

## Environment Variables
```
DATABASE_URL=postgresql://...
ANTHROPIC_API_KEY=sk-ant-...
EXTRACTION_MODEL=claude-haiku-4-5        # or claude-sonnet-4-6 for harder docs
SESSION_SECRET=<32-byte random string>   # signs the iron-session cookie
STORAGE_PROVIDER=local                   # or s3 (Phase 2)
STORAGE_LOCAL_PATH=./uploads             # OUTSIDE public/ — never served statically
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Cost guardrails (Fix #4) — a huge doc can't quietly burn money
MAX_FILE_SIZE_MB=20                      # hard cap, enforced server-side
MAX_PDF_PAGES=15                         # checked via pdf-lib before any API call
USD_TO_AED=3.6725                        # for estimated cost in AED
EXTRACTION_TIMEOUT_MS=120000             # a job stuck past this is shown as stale
```

---

## Demo / Seed Flow  (full loop in under 5 minutes — no file hunting)
A **real 3-page sample invoice PDF** is committed at `samples/sample-invoice.pdf`
(generated by `scripts/make-sample-pdf.ts`, pure JS via pdf-lib).

Running `npm run seed` will:
1. Create a default org ("Demo Corp") and an admin user (`admin@docledger.dev` / `demo1234`)
2. Create two record type templates: Invoice, Receipt
3. Insert two example records so the table isn't empty on first login

Then, logged in, the user clicks **"Process sample invoice"** on the upload
screen (or drops `samples/sample-invoice.pdf`) to watch the live loop:
upload → extract (3-page PDF) → review → save → table → export.
