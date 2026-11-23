# DASURECO SBU Portal — Full-Stack Architecture & Technical Reference

This document describes the complete technology stack, directory layout, database schema, security controls, API surface, and operational workflows of the **DASURECO Solar Business Unit (SBU) Operations & Monitoring Portal**.

---

## 1. High-Level Architecture

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                    Frontend SPA (React 19 + TypeScript)                   │
│  Vite 8 · Tailwind CSS v4 · Recharts 3 · ExcelJS · pdfjs-dist 6           │
│  Dev: http://localhost:3000 (/api proxy → 127.0.0.1:8080)                 │
│  Prod: Cloudflare Pages / Nginx static bundle + VITE_API_URL              │
└─────────────────────────────────────┬─────────────────────────────────────┘
                                      │ HTTPS / JSON REST + Multipart Uploads
                                      │ (HMAC Bearer Token + X-Admin-Password)
┌─────────────────────────────────────▼─────────────────────────────────────┐
│                   Backend API Engine (Rust Edition 2024)                  │
│  Axum 0.8 · Tokio Async Runtime · Tower-HTTP CORS · Argon2 · Calamine     │
│  In-Memory Cache (Arc<RwLock<AppState>>) + Transactional Write-Through    │
│  Listening on 127.0.0.1:8080                                              │
└───────────────────┬───────────────────────────────────┬───────────────────┘
                    │ sqlx 0.8 (WAL Mode, ACID Tx)      │ tokio::fs
┌───────────────────▼───────────────────┐ ┌─────────────▼───────────────────┐
│   Embedded SQLite Database (sbu.db)   │ │    Disk Binary Archive          │
│   37 Normalized Tables + Indexes      │ │    sbu-backend/storage/         │
│   One-time auto-import from *.json    │ │    pdf_archives/<category>/*.pdf│
└───────────────────────────────────────┘ └─────────────────────────────────┘
```

### Runtime Execution Model
1. **Startup**: Release serving validates an external signing secret and explicitly selected existing SQLite path before opening the database. A lifecycle file lock prevents serving during local provisioning/recovery. Initialized databases hydrate directly from SQLite without reading/writing legacy JSON. An uninitialized existing database may import valid legacy stores once; populated SQLite without the marker is refused. Normal startup never adds synthetic personnel. Explicit local CLI modes handle first administrator creation, development fixtures, fresh legacy import, and offline recovery. See the README for exact commands.
2. **Reads**: Authenticated read endpoints serve directly from the `Arc<RwLock<AppState>>` in-memory projection without querying SQLite for each read; latency depends on aggregation and serialization.
3. **Mutations**: Handlers validate RBAC + payloads, update `AppState` inside a short lexical `RwLock` guard, clone the applicable persistence payload (`PendingWrite`), drop the lock **before** `.await`, and commit transactionally to SQLite (`sbu-backend/src/db.rs`). Write errors return `500 Internal Server Error`; memory/commit synchronization and snapshot ordering remain separate architecture-audit work.

---

## 2. Technology Stack Summary

### Frontend (`d:\SBU System\frontend`)
| Layer | Package / Tool | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **UI Framework** | `react`, `react-dom` | `^19.3.1` | Component rendering & SPA routing state |
| **Language** | `typescript` | `~7.0.2` | Typed API contracts and domain models (strict compiler mode is not enabled) |
| **Build Tool** | `vite`, `@vitejs/plugin-react` | `^8.3.6` / `^6.1.2` | Dev server (`:3000`), `/api` proxy, production bundling |
| **Styling** | `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css` | `^4.3.5` / `^1.4.0` | Utility-first styling & dark/light theme variables |
| **Charts** | `recharts` | `^3.10.1` | Financial trends, MCO breakdowns, load collection & Gantt charts |
| **Excel Export** | `exceljs` | `^4.4.0` | Client-side `.xlsx` workbooks with formula-injection escaping |
| **PDF Viewing** | `pdfjs-dist` | `^6.5.438` | Embedded in-app viewer for Institutional PDF documents |
| **Icons** | `lucide-react` | `^1.72.0` | UI icon system |
| **Linting** | `oxlint` | `^1.90.0` | Fast static JS/TS linting (`npm run lint`) |

### Backend (`d:\SBU System\sbu-backend`)
| Layer | Crate | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Web Framework** | `axum` (`multipart`) | `0.8` | Routing, JSON extractors, scoped body limits, multipart uploads |
| **Async Runtime** | `tokio` (`full`) | `1` | Async I/O, `spawn_blocking` for CPU-bound workbook parsing |
| **HTTP Middleware** | `tower-http` (`cors`) | `0.6` | Explicit CORS origin allowlist, method/header restrictions |
| **Database** | `sqlx` (`runtime-tokio`, `sqlite`) | `0.8` | Embedded SQLite engine, WAL mode, offline compile-time migrations |
| **Serialization** | `serde`, `serde_json` | `1` / `1.0` | JSON wire serialization & nested config encoding |
| **Authentication** | `argon2` (`0.5`), `hmac` (`0.12`), `sha2` (`0.10`), `hex` (`0.4`), `rand` (`0.8`) | — | Argon2id password hashing + HMAC-SHA256 signed stateless session tokens |
| **Excel / Archive Guards** | `calamine` (`0.26`), `zip` (`2.2`) | — | Parsing Monthly Financial & MCO Account Status `.xlsx`/`.xls` files + ZIP central-directory bomb inspection |
| **Date / Time** | `chrono` (`serde`) | `0.4` | ISO timestamps, reporting periods, and date arithmetic |

---

## 3. Repository & Module Structure

### Root (`d:\SBU System`)
- `HOSTINGER_VPS_MIGRATION.md` — Step-by-step production deployment guide for Hostinger VPS + Nginx + systemd.
- `FULL_STACK_ARCHITECTURE.md` — This full-stack technical reference.
- `README.md` — Quick-start functional overview.
- `start.bat` — Windows helper to launch both backend and frontend locally.

### Frontend (`frontend/src/`)
| Path | Responsibility |
| :--- | :--- |
| `main.tsx`, `App.tsx`, `api.ts`, `types.ts`, `index.css` | App bootstrap, root navigation, shared REST client (`api.ts`), global styles |
| `config/apiConfig.ts` | Resolves `VITE_API_URL` (production) or empty base (local Vite `/api` proxy) |
| `context/NotificationContext.tsx`, `ThemeContext.tsx` | Toast notifications and persisted light/dark UI theme state |
| `hooks/useBodyScrollLock.ts` | Modal scroll lock lifecycle hook |
| `views/` | Top-level pages: `LoginPage`, `ExecutiveDashboardView`, `TechnicalView`, `FinancialView`, `InstitutionalView`, `RequestApprovalView`, `CalendarView`, `MyAssignedTasksView`, `AdminPersonnelView` |
| `views/admin/`, `views/technical/` | Admin views (`AdminAllowanceRatesView`, `AdminBatchesBarangaysView`) & Technical subviews (`TechnicalAlertsCommandCenter`, `PersonnelServiceMemoView`) |
| `components/` | Feature-grouped modals, tables, and charts across `accountStatus/`, `admin/`, `auth/`, `barangayVisits/`, `calendar/`, `common/`, `fieldTravel/`, `financial/`, `institutional/`, `requests/`, `serviceMemos/`, `unitMovements/` |
| `types/` | Domain TypeScript interfaces (`accountStatus`, `assignedTask`, `auth`, `barangayVisit`, `calendar`, `fieldTravel`, `institutionalPdf`, `loadCollection`, `monthlyReport`, `serviceMemo`, `technicalSummary`, `travelAllowance`, `unitMovement`) |
| `utils/spreadsheetSanitize.ts` | `sanitizeSpreadsheetCell()` neutralizing Excel formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) |
| `utils/exportAccountStatusExcel.ts`, `exportBarangayVisitsExcel.ts`, `exportLoadCollectionsExcel.ts` | Safe `.xlsx` export generators |
| `utils/imageCompression.ts` | Client-side raster image validation (rejects SVG/non-images) & compression before upload |
| `utils/authToken.ts`, `calendarRecurrence.ts`, `accountStatusLocation.ts`, `taskGrouping.ts`, `zoomPosition.ts` | Token storage, recurrence expansion, barangay location matching, task grouping, modal scaling |
| `public/_headers` | Cloudflare Pages HTTP security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) |

#### Institutional archives and permissions

The five Institutional PDF archives are Highlights & Milestones, Minutes of the Meeting, Policies & Manuals, Board Resolutions, and NEA Approvals. `types/institutionalPdf.ts` defines their navigation order. The sidebar shows the archives the current user can access, and opening the module selects the first permitted archive in that order. The backend checks the permission for the requested category on PDF routes.

The former Committee & Coordinators and Organizational Chart screens are retired. Personnel settings use the current `ALL_SUBTAB_IDS` list to exclude retired IDs from section counts and from the permission editor's initial selection. Existing permissions can be reviewed in Administration when a user needs access to an archive.

### Backend (`sbu-backend/`)
| File | Responsibility |
| :--- | :--- |
| `migrations/0001_initial_schema.sql` | Initial relational SQLite DDL (37 normalized tables + indexes) |
| `src/main.rs` | Axum router, HTTP handlers, RBAC enforcement, CORS/security middleware, `AppState`, unit & SQLite integration tests |
| `src/db.rs` | SQLite pool initialization (`WAL`, `foreign_keys`, `busy_timeout`), startup JSON-to-SQLite migration/hydration, and transactional sync functions |
| `src/models.rs` | All domain structs and request/response DTOs |
| `src/auth.rs` | Argon2id password hashing/verification, HMAC-SHA256 bearer token issuance/verification, `AuthenticatedUser` extractor, login `AuthRateLimiter` |
| `src/storage.rs` | Runtime path resolution (`SBU_DATA_DIR`, `SBU_PDF_STORAGE_DIR`), crash-safe atomic JSON writer with per-file mutex & Windows retry loop |
| `src/excel_parser.rs` | Hardened Excel workbook parsing (magic-byte checks, ZIP central-directory 50 MB uncompressed cap, 50k row cap, filename sanitization) |
| `src/seed_barangays.rs` | Initial DASURECO barangay/municipality reference seed data |

---

## 4. Database Architecture (`SQLite` via `sqlx`)

The database runs embedded at `SBU_DB_PATH` (default: `sbu-backend/data/sbu.db`) in **Write-Ahead Logging (`WAL`)** mode with foreign keys enabled.

### Normalized Tables (`0001_initial_schema.sql`)
- **System & Sequencing**: `system_meta`, `sequence_counters`
- **Identity & RBAC**: `personnel_types`, `personnel_accounts`, `personnel_allowed_subtabs`
- **Master Reference & Portfolio**: `project_batches`, `barangays`, `projects`, `mco_accounts`
- **Technical Operations**:
  - `service_memos`, `service_memo_assigned_personnel`, `service_memo_barangays`, `service_memo_requests`, `service_memo_unit_findings`, `service_memo_proof_photos`
  - `unit_movements`
  - `barangay_visits`
- **Field Travel & Module B Allowances**:
  - `allowance_rate_config`, `allowance_location_multipliers`
  - `travel_schedules`, `travel_itinerary_items`, `travel_amendment_logs`, `travel_amendment_changes`
  - `travel_allowance_requests`, `travel_allowance_daily_items`, `travel_allowance_approval_logs`
- **Account Status Tagging**: `account_status_snapshots`, `account_status_records` (`UNIQUE(period, user_code)`) — supports targeted `upsert_account_status_snapshot`, single-row `update_single_account_status_record`, and cascading `delete_account_status_period`
- **Financial & Collections**: `load_collections`, `monthly_reports`, `monthly_report_cash_flow_items`, `monthly_report_subsidiary_ledgers`
- **Scheduling, Tasks & Institutional Archives**: `deliverables`, `deliverable_excluded_dates`, `deliverable_completed_dates`, `assigned_tasks`, `institutional_pdfs` (metadata linked to binary files on disk)

---

## 5. Security & Hardening Controls

| Area | Implementation |
| :--- | :--- |
| **Password Security** | Passwords hashed with **Argon2id** (`argon2`); password hashes are never serialized in API responses; legacy plaintext records are hashed during the one-time SQLite import without rewriting source JSON. |
| **Session Auth & Rate Limiting** | Stateless **HMAC-SHA256** signed tokens (`Authorization: Bearer ...`) + per-IP/username `AuthRateLimiter` blocking brute-force attempts after repeated failures. |
| **RBAC & Admin Delete Guards** | Protected routes use `AuthenticatedUser` with subtab/admin checks; login/health are public. Selected operational deletes require `X-Admin-Password`; administrative configuration and secretary task deletion have different rules. Memo permission gaps remain separate audit work. |
| **Scoped Upload Limits** | Global JSON body cap **`2 MB`**; Excel/attendance upload routes **`15 MB`** (`/api/account-status/parse`, `/api/account-status/import`, `/api/monthly-reports/extract`, `/api/technical/memos/{id}/attend`); Institutional PDF upload route **`25 MB`**. |
| **Excel & ZIP Bomb Guards** | Verifies `.xlsx`/`.xls` magic bytes, inspects ZIP central directory before decompression (50 MB max uncompressed ceiling), caps parsed sheets at 50,000 rows, runs `calamine` inside `tokio::task::spawn_blocking`, and sanitizes filenames (`128` char cap, control chars stripped). |
| **Proof Photo & Spreadsheet Safety** | Backend caps proof photos at `3` per unit, permits only `image/jpeg`, `image/png`, `image/webp` base64 data URLs with verified raster magic bytes (`<= 500 KB` decoded). Frontend sanitizes exported Excel cells against formula injection (`spreadsheetSanitize.ts`). |
| **CORS & HTTP Headers** | Explicit `SBU_CORS_ORIGINS` allowlist; Vite dev `allowedHosts` whitelist (`['localhost', '127.0.0.1', '.trycloudflare.com']`); Axum injects `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Cache-Control: no-store` on `/api/*`. |

---

## 6. REST API Surface (`sbu-backend`)

### Health & Summaries
- `GET /api/health` — Backend status check (unauthenticated)
- `GET /api/dashboard/stats` — Role-scoped Executive Dashboard aggregation
- `GET /api/technical/summary` — Technical Operations Command Center KPIs & alerts

### Authentication & Self-Service
- `POST /api/auth/login` — Authenticate user & issue HMAC session token
- `GET /api/auth/me` · `PATCH /api/auth/me` — Fetch/update current user profile
- `POST /api/auth/change-password` — Change authenticated user password

### Reference Data (Authenticated)
- `GET /api/reference/barangays`
- `GET /api/reference/project-batches`
- `GET /api/reference/personnel`
- `GET /api/reference/allowance-rates`

### Technical Operations
- **Service Memos & Inspections**:
  - `GET / POST /api/technical/memos`
  - `PUT / DELETE /api/technical/memos/{id}`
  - `PATCH /api/technical/memos/{id}/status`
  - `PATCH /api/technical/memos/{id}/attend` *(15 MB limit + proof photo validation)*
  - `GET /api/unit-inspections`
- **Unit Movements**:
  - `GET / POST /api/technical/movements`
  - `PUT / DELETE /api/technical/movements/{id}`
  - `PATCH /api/technical/movements/{id}/status`
- **Field Travels**:
  - `GET / POST /api/technical/travels`
  - `GET /api/technical/travels/lookup`
  - `PUT / DELETE /api/technical/travels/{id}`
  - `POST /api/technical/travels/{id}/amend` · `POST /api/technical/travels/{id}/cancel`
- **Barangay Visits**:
  - `GET / POST /api/technical/barangay-visits`
  - `PUT / DELETE /api/technical/barangay-visits/{id}`
- **MCO Accounts & Account Status Snapshots**:
  - `GET /api/technical/accounts` · `PATCH /api/technical/accounts/{id}/tag`
  - `GET /api/account-status`
  - `POST /api/account-status/parse` *(15 MB)*
  - `POST /api/account-status/import` *(15 MB)*
  - `PATCH /api/account-status/{period}/{user_code}`
  - `DELETE /api/account-status/{period}`

### Financial & Load Collections
- `GET / POST /api/financial/load-collections`
- `PUT / DELETE /api/financial/load-collections/{id}`
- `GET / POST /api/monthly-reports` · `DELETE /api/monthly-reports/{id}`
- `POST /api/monthly-reports/extract` *(15 MB Excel extractor)*

### Requests & Approvals (Module B Travel Allowances)
- `GET / POST /api/requests/travel-allowances`
- `GET / PUT / DELETE /api/requests/travel-allowances/{id}`
- `POST /api/requests/travel-allowances/{id}/decision`
- `POST /api/requests/travel-allowances/{id}/cancel`

### General, Deliverables, Tasks & Institutional PDFs
- `GET / POST /api/general/projects`
- `GET / POST /api/general/deliverables` · `PUT / DELETE /api/general/deliverables/{id}` · `PATCH /api/general/deliverables/{id}/status`
- `GET / POST /api/general/tasks` · `GET /api/general/tasks/mine` · `PUT / DELETE /api/general/tasks/{id}` · `PATCH /api/general/tasks/{id}/status`
- `GET /api/institutional/{category}/documents`
- `POST /api/institutional/{category}/documents` *(25 MB PDF upload)*
- `GET /api/institutional/{category}/documents/{id}/file` · `DELETE /api/institutional/{category}/documents/{id}`

### Admin Configuration
- `GET / POST /api/admin/personnel` · `PUT / DELETE /api/admin/personnel/{id}` · `POST /api/admin/personnel/{id}/reset-password`
- `GET / POST /api/admin/personnel-types` · `PUT / DELETE /api/admin/personnel-types/{id}`
- `GET / POST /api/admin/project-batches` · `PUT / DELETE /api/admin/project-batches/{id}`
- `GET / POST /api/admin/barangays` · `PUT / DELETE /api/admin/barangays/{id}`
- `GET / PUT /api/admin/allowance-rates`

---

## 7. Environment Variables & Verification Commands

### Environment Variables
| Component | Variable | Purpose |
| :--- | :--- | :--- |
| **Backend** | `SBU_AUTH_SECRET` | HMAC-SHA256 token signing key (required in production) |
| **Backend** | `SBU_DATA_DIR` | Directory containing legacy/seed JSON files & default data root |
| **Backend** | `SBU_DB_PATH` | Full file path to SQLite database (default: `<SBU_DATA_DIR>/sbu.db`) |
| **Backend** | `SBU_PDF_STORAGE_DIR` | Directory holding uploaded Institutional PDF files |
| **Backend** | `SBU_CORS_ORIGINS` | Comma-separated allowed origins for CORS |
| **Frontend** | `VITE_API_URL` | Optional API origin override for static hosting (e.g., Cloudflare Pages) |

### Verification Commands
```powershell
# Frontend lint & production build check
npm --prefix "d:\SBU System\frontend" run lint
npm --prefix "d:\SBU System\frontend" run build

# Backend clippy, build, and unit + SQLite integration tests
cargo clippy --manifest-path "d:\SBU System\sbu-backend\Cargo.toml" --all-targets
cargo test --manifest-path "d:\SBU System\sbu-backend\Cargo.toml"
```

## 8. Local provisioning, development isolation, and recovery

- `src/provisioning.rs` handles `--provision-admin`, debug-only `--provision-dev-accounts`, `--import-legacy`, and `--recover-admin`; all require `--db ABSOLUTE_PATH` and interactive path confirmation. No HTTP provisioning/recovery endpoint exists. All commands refuse when localhost:8080 is occupied and hold the same per-database lifecycle lock as serving. Keep other SQLite tools stopped too; the lock coordinates participating application processes, not arbitrary third-party clients.
- Administrator provisioning prompts for a confirmed hidden password, uses existing Argon2id/policy and administrator permissions, and refuses personnel replacement. Development provisioning requires a new file and seeds four synthetic accounts along with synthetic operational fixtures such as projects, MCO accounts, unit movements, and load collections. It marks the database so release serving refuses it. Existing local test accounts are left untouched. `src/development_accounts.rs` is excluded from release compilation.
- `frontend/src/dev/QuickLogin.dev.tsx` contains the original four development shortcuts. `LoginPage.tsx` conditionally lazy-imports it only under `import.meta.env.DEV`. The shortcuts call the real login API and never create or activate accounts. `npm run verify:security` checks actual development rendering and scans production artifacts for shortcut/credential leakage.
- Release serving requires a secure external signing key; the fixed development key has been removed. Missing development keys are random per process. Key rotation invalidates all tokens. Password recovery alone does not revoke tokens.
- Recovery opens an existing file without migrations, verifies the applied migration checksum and personnel schema, and changes only a confirmed active administrator's password fields. It does not promote/reactivate accounts. A compatible backend build, a stopped service, and filesystem access are required.
- Existing accounts retain hashes, IDs, permissions, and activation flags. Valid legacy JSON imports remain supported; invalid personnel input fails instead of substituting fixtures. No changes to `0001_initial_schema.sql` or the relational schema are required.
- See README and HOSTINGER_VPS_MIGRATION for Windows/Linux commands and backup precautions. Review/remove development shortcuts permanently before final production acceptance. Historical credential literals remain in older Git commits; owner-controlled production rotation is a separate deployment prerequisite.

### Fresh production data setup

Fresh `--provision-admin` initialization creates only the owner-selected administrator,
its permission rows, schema/import metadata, and a neutral allowance configuration.
All operational tables and sequence counters start empty. No projects, MCO accounts,
collections, documents, memos, travel records, tasks, or financial reports are seeded.
Unconfirmed DASURECO personnel categories, project batches, barangays, and location
multipliers are also left empty. Configure approved master references and a positive
approved allowance rate through Administration before operational use; zero is the
unconfigured initial base rate, not an approved financial policy. Existing SQLite
records/configuration remain authoritative and are not cleared or reseeded. Missing
legacy stores fall back to empty collections, never development fixtures.
Synthetic operational fixtures remain available only through explicit debug development
provisioning into a new database and unit tests. The four development Quick Login
options, styling, real backend authentication, and permissions are unchanged.
