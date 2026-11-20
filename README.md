# DASURECO Solar Business Unit (SBU) Operations & Monitoring System

A centralized operations, technical, financial, and institutional management platform built specifically for **Davao del Sur Electric Cooperative, Inc. (DASURECO)** under the National Electrification Administration (NEA) framework.

---

## Authentication setup and development Quick Login

Existing SQLite accounts, hashes, IDs, activation flags, and permissions remain authoritative. Startup never inserts demo accounts. The commands below are instructions for an operator; they have not been run against operational data by the security cleanup.

**Existing local database:** keep its path and start the backend normally. Existing Quick Login options still work if their test accounts already exist with the expected public test passwords. Quick Login never creates, activates, resets, or grants permissions to accounts. Changed passwords require normal login; do not overwrite an operational account to make a shortcut work.

**New isolated development database:** stop the backend, then explicitly provision synthetic accounts using a new database filename. The parent directory must exist. This command is available only in debug builds:

```powershell
cargo run --manifest-path sbu-backend/Cargo.toml -- --provision-dev-accounts --db "D:\SBU System\sbu-backend\data\development.db"
$env:SBU_DB_PATH = 'D:\SBU System\sbu-backend\data\development.db'
cargo run --manifest-path sbu-backend/Cargo.toml
```

The command displays the resolved path and requires you to type it exactly (Windows may display a `\\?\` prefix). It refuses an existing database, and never runs automatically. No password values are printed. These four identities/credentials are PUBLIC synthetic fixtures in `development_accounts.rs` and `frontend/src/dev/QuickLogin.dev.tsx`; never reuse them for real accounts. Release servers refuse newly marked development databases.

Run `npm --prefix frontend run dev` for all four original Quick Login buttons and their original styling. They submit the normal `POST /api/auth/login` request. Vite's `import.meta.env.DEV` guards the lazy import, removing the entire shortcut module, labels, identities, and passwords from production output. Do not copy this module to `public/` or put real secrets in `VITE_*` variables.

**New production administrator:** create the parent directory, stop the backend, and use a new explicitly selected database:

```powershell
cargo run --release --manifest-path sbu-backend/Cargo.toml -- --provision-admin --db "D:\SBU System\sbu-backend\data\production.db"
```

The Linux equivalent is `sbu_backend --provision-admin --db /var/lib/dasureco-sbu/data/sbu.db`. Confirm the displayed path; enter the administrator identity and hidden password twice. Passwords are never CLI arguments. Personnel and permissions are inserted transactionally; existing personnel prevent provisioning. The command exits without HTTP serving. Do not provision test accounts into this database.

**Signing secret:** release serving requires a strong externally generated `SBU_AUTH_SECRET` of at least 32 bytes, an explicit absolute `SBU_DB_PATH`, and an existing database. Obvious placeholders and low-diversity values are rejected; this validation is not an entropy estimator. Use a cryptographically random secret, such as a securely stored 32-byte random value encoded as hex. Debug serving may generate a random process-local key when unset. Changing the key invalidates all existing sessions; users sign in again. Keep the same external key across production restarts.

**Offline recovery:** stop the backend and run `sbu_backend --recover-admin --db ABSOLUTE_EXISTING_DATABASE`. Confirm the database path and exact active administrator username twice, then enter the replacement password twice with hidden input. Recovery verifies the embedded migration checksum and existing schema; it does not migrate or create a database. Only the selected administrator's hash/password-status fields change. It does not activate/deactivate accounts or promote staff. If no active administrator exists, stop and use an owner-approved recovery plan; no unsafe automatic promotion is provided. Existing issued tokens are not revoked by a password reset; after suspected compromise, rotate the signing key separately.

**Legacy import:** existing initialized databases skip JSON loading. To import legacy JSON into a NEW database, explicitly set an absolute `SBU_DATA_DIR` and run `sbu_backend --import-legacy --db ABSOLUTE_NEW_DATABASE`. Valid existing Argon2 hashes are preserved; older plaintext passwords are hashed for SQLite, leaving source JSON untouched. Malformed personnel JSON, invalid hashes, and duplicate/empty IDs/usernames fail with an actionable error. The `json_migrated_v1` marker still prevents repeat import. A populated SQLite database missing its marker is refused rather than overwritten. No SQL migration file was changed.

**Before the final production acceptance:** permanently review/remove development Quick Login as the owner intends; review imported accounts and rotate any passwords exposed in earlier source/history. Old commits contain demo credentials and synthetic contact data; this cleanup does not rewrite history or rotate operational credentials. A Git baseline is not a database backup. See [HOSTINGER_VPS_MIGRATION.md](HOSTINGER_VPS_MIGRATION.md) for consistent SQLite/PDF backups and Linux deployment.

Security regression checks (synthetic temporary databases only):

```powershell
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix frontend run verify:security
cargo test --manifest-path sbu-backend/Cargo.toml
cargo clippy --manifest-path sbu-backend/Cargo.toml --all-targets
```

## 🌟 Architecture Overview

```text
┌─────────────────────────────────────────────────────────────┐
│             Modern React 19 + TypeScript Frontend           │
│  - Collapsible Sidebar with DASURECO SBU Official Emblem    │
│  - Recharts for 12-Month & 3-Year Comparative Visualizations│
│  - Tailwind CSS Glassmorphic Dark UI                        │
│  - Port: http://localhost:3000                              │
└──────────────────────────────┬──────────────────────────────┘
                               │ JSON REST API
┌──────────────────────────────▼──────────────────────────────┐
│                  High-Performance Rust Backend              │
│  - Built with Axum 0.8, Tokio Async Runtime, Serde          │
│  - Dynamic multi-year collection efficiency aggregation     │
│  - Real-time technical incident ticketing & MCO tagging     │
│  - Port: http://localhost:8080                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 📑 Module Hierarchy & Features

### 1. Executive Dashboard (Home View upon Login)
* **Top KPI Cards:**
  * Total Collection Efficiency (interactive sparkline, project-level filtering)
  * Total Active Projects (installed capacity in kWp)
  * Total Active Agents (supervisory audit counters)
  * Total Active MCOs (Member-Consumer-Owners count)
* **Technical Action Alert Banner:**
  * Total Unattended Service Memos
  * Total Unvisited Agents
  * Total Dormant Accounts
* **12-Month Rolling Trend Graph:** Comparative analysis vs NEA 90% benchmark
* **Active Solar Installations Snapshot**

### 2. Technical Module
* **Top Warning Counters (on load):**
  * Total Unattended Service Memos
  * Total Unvisited Agents
  * Total Dormant Accounts
* **Service Memos & Incident Reporting:**
  * Log new incidents, set severity (High/Med/Low), assign technicians
  * Toggle "Attended" vs "Unattended" status with resolution notes
* **Schedule of Travels:**
  * Track itineraries, destinations, barangay routes, and mission objectives
* **Barangay Visit Monitoring:**
  * Log supervisory site visits, MCOs visited, and key findings
* **MCO Account Status Tagging:**
  * Tag individual accounts as **Active** or **Dormant**
  * Group and filter per Project Batch (Batch 1, Batch 2, Batch 3)

### 3. Financial Module
* **Monthly Financial Reports:**
  * Income Statement, Balance Sheet, Cash Flows Statement
  * Multi-period view: **Past 3 Years (FY 2024–2026)** and **Past 12 Months breakdown**
  * Visual comparative bar and line charts for revenue, OpEx, and operating surplus
* **Collection Efficiency Analytics:**
  * Performance breakdown **Per Project Batch**
  * Performance breakdown **Per Area / Barangay** grouped by Project Batch
  * System-wide Overall Collection Efficiency gauge
  * Dual comparative graphs: 12-month rolling trend and 3-year performance

### 4. Institutional Module
* **Committee Members & SBU Coordinators:** Full leadership and field staff directory
* **Interactive Organizational Chart:** Visual hierarchy from BOD and GM down to field agents
* **Document Repository:**
  * Operational Highlights & Milestones
  * Minutes of the Meeting (MOM Archive)
  * Policies and Technical SOP Manuals
  * DASURECO Board Resolutions
  * NEA Regulatory Approvals & Subsidies

### 5. General Module
* **History of Projects (Master Portfolio):**
  * Project Name, Location / Barangay, Capacity (kWp), Implementation Date, Batch, Status
  * Modal form to register new solar microgrids and SHS clusters

---

## 🚀 Running on Localhost

### 1. Run the Rust Backend Engine
```powershell
cd sbu-backend
cargo run
# Starts on http://127.0.0.1:8080
```

### 2. Run the Frontend Web Application
```powershell
cd frontend
npm run dev
# Starts on http://localhost:3000
```

Or double-click `start.bat` from the root folder to start both simultaneously.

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
