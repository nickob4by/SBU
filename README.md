# DASURECO SBU Operations & Monitoring System

An internal web application for the Solar Business Unit of Davao del Sur Electric Cooperative, Inc. (DASURECO). It brings field operations, financial reporting, institutional records, and personnel administration into one system. The React and TypeScript frontend communicates with a Rust API built with Axum. The backend stores application records in SQLite and keeps uploaded PDFs on disk.

## What the system covers

| Area | Workflows |
| --- | --- |
| Executive dashboard | Operations indicators, trends, and technical alerts |
| Technical | Service memos, unit movement and deployment, field travel, barangay visits, and active or dormant member accounts |
| Financial | Monthly financial statements, comparative reporting, and daily load collections |
| Institutional | PDF archives for highlights, meeting minutes, policies and manuals, board resolutions, and NEA approvals |
| Calendar and approvals | Events, assigned tasks, and travel allowance requests and approvals |
| Administration | Personnel accounts and permissions, categories, project batches, barangays, and allowance rates |

## Repository layout

| Path | Contents |
| --- | --- |
| `frontend/` | React application, Vite configuration, and frontend build security check |
| `sbu-backend/` | Rust API, authentication, account provisioning, and storage |
| `sbu-backend/migrations/` | SQLite schema migrations |
| [Hostinger VPS runbook](HOSTINGER_VPS_MIGRATION.md) | Backups, migration, production deployment, recovery, and rollback |
| [Full-stack architecture](FULL_STACK_ARCHITECTURE.md) | Application architecture and implementation details |

## Run locally on Windows

### 1. Install the tools and frontend dependencies

Install Git, Node.js with npm, and a stable Rust toolchain with Cargo. The locked Vite package requires Node.js 20.19+ in the 20.x line or 22.12+. The backend manifest declares Rust 1.89 as its minimum. The [runbook](HOSTINGER_VPS_MIGRATION.md#layout-and-prerequisites) records the toolchain versions used for validation.

Run the remaining commands in PowerShell from the repository root. If you need a checkout first, sign in to GitHub with an account that can access the repository.

```powershell
git clone https://github.com/nickob4by/SBU.git
Set-Location SBU
npm --prefix frontend ci
```

If you already have the project open, start with the npm command from its root folder.

### 2. Start the backend with an isolated development database

With the backend stopped, run the following once to create a new local database with synthetic development accounts. Confirm the exact path displayed by the provisioning command. It requires a new filename and refuses to replace an existing database.

```powershell
$devData = Join-Path (Get-Location).Path 'sbu-backend/data/development'
New-Item -ItemType Directory -Force -Path $devData | Out-Null
$env:SBU_DB_PATH = Join-Path $devData 'sbu.db'
$env:SBU_PDF_STORAGE_DIR = Join-Path $devData 'pdf_archives'

cargo run --locked --manifest-path sbu-backend/Cargo.toml -- --provision-dev-accounts --db "$env:SBU_DB_PATH"
```

Start the server in the same terminal once provisioning succeeds. On later runs, set the same environment variables and start the server with the existing development database.

```powershell
cargo run --locked --manifest-path sbu-backend/Cargo.toml
```

The API listens on `127.0.0.1:8080`. For an existing initialized database, point `SBU_DB_PATH` at its absolute path and use its corresponding PDF storage directory and existing accounts. Keep operational datasets separate from the development setup.

### 3. Start the frontend

Open a second PowerShell terminal at the repository root.

```powershell
npm --prefix frontend run dev
```

Open [http://localhost:3000](http://localhost:3000). Vite proxies `/api` to the backend. If the UI loads but sign-in fails, check the backend terminal and verify the health endpoint from PowerShell.

```powershell
Invoke-RestMethod http://127.0.0.1:8080/api/health
```

The four Quick Login buttons use the normal backend login endpoint with synthetic accounts. They are available in Vite's development server and require the matching development accounts in SQLite. Production builds exclude the Quick Login module, and release servers refuse databases marked for development.

## Build and verify

Run these commands from the repository root. The frontend build produces `frontend/dist/` and automatically runs the production credential-exclusion check. The separate security command also checks development Quick Login rendering.

```powershell
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix frontend run verify:security
cargo test --locked --manifest-path sbu-backend/Cargo.toml
cargo clippy --locked --manifest-path sbu-backend/Cargo.toml --all-targets
```

## Deploy to Hostinger VPS

Use the [Hostinger VPS runbook](HOSTINGER_VPS_MIGRATION.md) for the exact Linux commands and configuration. Build the frontend and Rust release binary from the same reviewed revision. Nginx serves the frontend over HTTPS and proxies `/api` to the backend on `127.0.0.1:8080`, where systemd manages the backend process.

1. Back up SQLite and the PDF archive together before migrating or updating an existing installation.
2. Choose the account initialization workflow that matches the installation. Reuse an initialized SQLite database, explicitly import legacy JSON into a new database, or provision the first administrator with `--provision-admin`. For offline administrator recovery, follow the runbook's `--recover-admin` procedure.
3. Configure the service environment and writable runtime paths. For a fresh installation, use Administration to set approved personnel categories, project batches, barangays, and allowance rates before operational use. Operational tables start empty.
4. Verify HTTPS, API health, normal sign-in, permissions, and PDF access before release acceptance.

| Variable | Use |
| --- | --- |
| `SBU_DB_PATH` | Absolute path to the SQLite database. Required for release serving. |
| `SBU_AUTH_SECRET` | Strong, randomly generated signing secret of at least 32 bytes. Required for release serving. Keep it stable across restarts. Rotation signs users out. |
| `SBU_PDF_STORAGE_DIR` | PDF archive directory. Set a persistent, writable absolute path on the VPS. |
| `SBU_DATA_DIR` | Backend data directory. Set an absolute legacy source directory when following the import workflow. |
| `SBU_CORS_ORIGINS` | Allowed frontend origins when cross-origin API access is needed. See the runbook for the same-origin Nginx setup. |

Keep database files, JSON exports, uploaded documents, backups, and production secrets outside Git. Keep secrets out of `VITE_*` variables because Vite exposes them to browser code.

### Pull and deploy updates on Hostinger VPS (IT workflow)

Once the repository is cloned on the VPS (default path `/opt/dasureco-sbu/app`), IT does not need to re-clone for future updates. Pull the latest `main` branch and rebuild only what changed:

1. **Pull the latest changes**

```bash
cd /opt/dasureco-sbu/app
git checkout main
git pull --ff-only origin main
```

2. **Rebuild and deploy the frontend** (whenever `frontend/` changed)

```bash
cd /opt/dasureco-sbu/app/frontend
npm ci
npm run build
sudo rsync -av --delete dist/ /var/www/dasureco-sbu/
```

3. **Rebuild and restart the backend** (whenever `sbu-backend/` changed)

```bash
# Build the updated Linux release binary
cd /opt/dasureco-sbu/app/sbu-backend
cargo build --release --locked

# Stop the service, take a consistent SQLite backup, then start it again
sudo systemctl stop dasureco-sbu
mkdir -p /var/lib/dasureco-sbu/backups
sqlite3 -readonly /var/lib/dasureco-sbu/data/sbu.db ".backup '/var/lib/dasureco-sbu/backups/sbu-$(date +%Y%m%d-%H%M%S).db'"
sudo systemctl start dasureco-sbu

# Verify service status and health endpoint
sudo systemctl status dasureco-sbu --no-pager
curl --fail --silent --show-error http://127.0.0.1:8080/api/health
```

> **Note:** If an update only touches `frontend/`, run steps 1 and 2 only—no backend rebuild or downtime is required. Runtime files (`/var/lib/dasureco-sbu/` and `/etc/dasureco-sbu/backend.env`) live outside Git and are preserved across `git pull`.
