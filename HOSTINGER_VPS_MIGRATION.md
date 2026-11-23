# DASURECO SBU: Hostinger VPS deployment and recovery

This guide is for a future operator-approved deployment. The security cleanup does not deploy, transfer runtime data, or change operational credentials.

## Layout and prerequisites

Use a Linux release build of the Rust backend, SQLite, Nginx, and systemd. `Cargo.toml` declares Rust 1.89 as its minimum; the tested Windows compiler was Rust 1.99.0. The declared minimum is not proof that the full locked dependency graph has been tested on that compiler. Use a compatible current stable toolchain and build with `--locked`. The Windows executable cannot run on Linux.

The currently installed/locked Vite 8.3.8 declares Node `^20.19.0 || >=22.12.0`; the Windows validation used Node 24.19.0. Recheck the selected release's Vite package metadata if dependencies change. Frontend builds require development dependencies, so do not use `npm ci --omit=dev` in the build environment. The resulting static files do not require Node on the serving VPS.

- Backend executable: `/opt/dasureco-sbu/app/sbu-backend/target/release/sbu_backend`
- Database: `/var/lib/dasureco-sbu/data/sbu.db`
- PDF archive: `/var/lib/dasureco-sbu/pdf_archives`
- Configuration: `/etc/dasureco-sbu/backend.env`
- Static frontend: `/var/www/dasureco-sbu`

Create a dedicated `sbuapp` service user and these directories with appropriate ownership. Restrict runtime directories to the service user/group (for example mode 750); keep configuration and backups private. Use `umask 077` during provisioning and backup creation. On Windows, use an owner-restricted NTFS directory. Provisioning inherits filesystem permissions; it does not configure Windows ACLs.

## 1. Back up Windows data consistently

Git contains source, not the operational database or uploaded PDFs. A Git baseline cannot restore runtime records.

For a consistent SQLite/PDF migration, pause application writes by stopping the backend normally (Ctrl+C in its console), confirm it has exited, and keep it stopped until BOTH the database backup and archive copy finish. Do not assume a forced termination flushed/checkpointed WAL. Never copy just the main database from a running installation or independently copy changing WAL/SHM files.

Use the SQLite backup API or CLI `.backup` to produce a standalone snapshot in an owner-restricted backup directory outside the repository. For example, with the SQLite CLI installed:

```powershell
sqlite3 -readonly "D:\SBU System\sbu-backend\data\sbu.db" ".backup 'D:/secure-sbu-backup/sbu.db'"
sqlite3 -readonly "D:\secure-sbu-backup\sbu.db" "PRAGMA quick_check;"
```

The destination parent directory must already exist. Expect `ok` from the check. Back up the PDF category directories during the same write pause, preserving their layout. Test restoration on a separate directory/database before migration. A live `.backup` gives a consistent SQLite snapshot, but a separately changing PDF tree is not transactionally synchronized with it; pause writes for a matched set.

Keep WAL/SHM files associated with the original installation intact. Use the standalone backup for transfer. Do not delete sidecars as a cleanup step.

For legacy JSON migration, copy an explicitly selected, consistent set of legacy stores and PDFs privately; use the explicit import command below against a NEW database. Do not use JSON re-import to replace an initialized SQLite installation.

## 2. Prepare source and runtime artifacts separately

After the reviewed source baseline has actually been committed, export that approved commit, excluding untracked runtime files by construction:

```powershell
git archive --format=tar --output "$env:TEMP\dasureco-sbu-source.tar" APPROVED_COMMIT_HASH
```

Record the exact approved commit and build both the frontend and backend from that exported revision. A Git archive contains the files from the selected commit, so include all reviewed release changes in that commit before exporting.

Review the archive contents before upload. Do not recursively upload the whole working directory/backend directory, and do not transfer `.git`, `.env`, private keys, `data/`, `storage/`, `target/`, or `node_modules/` with source. This repository's older commits contain public test credentials; review any source revision before publishing it.

Transfer the reviewed source archive over SSH to a new release directory, then build on Linux:

```bash
cd /opt/dasureco-sbu/app/sbu-backend
cargo test --locked
cargo clippy --locked --all-targets
cargo build --release --locked
```

Run Linux builds as the service/build user with write permission to the source/build directory. These Linux checks are required at deployment time; successful Windows validation does not replace them.

Transfer the standalone database backup and PDF archive separately to the private runtime directories. Use the explicit backup filename, not a `sbu.db*` wildcard. Do not replace an existing VPS database without a separate backup/restore approval. Set runtime ownership to `sbuapp:sbuapp`.

## 3. Choose exactly one account initialization workflow

All local CLI modes require `--db` with an absolute path. They print the resolved path and require it to be typed exactly. Stop the backend first. The commands also hold the per-database lifecycle lock and reserve localhost:8080 to prevent concurrent application use. Keep other SQLite tools stopped too; those tools do not participate in the lifecycle lock. Lock files are persistent coordination files, not stale-file indicators; never remove one to bypass a lock.

### Existing SQLite installation

Restore the standalone backup to the selected path and retain every account, hash, ID, permission, and activation flag. Do not run provisioning or import. An initialized SQLite database hydrates directly; ambient legacy JSON is not read or rewritten.

Review which imported accounts are appropriate for production. Rotate any live password that matches a historically exposed test password through an owner-approved normal account workflow. The source cleanup does not rotate existing users automatically.

### Brand-new production installation

Run as `sbuapp`, before starting systemd:

```bash
/opt/dasureco-sbu/app/sbu-backend/target/release/sbu_backend --provision-admin --db /var/lib/dasureco-sbu/data/sbu.db
```

Confirm the resolved database path exactly as displayed. Enter the administrator identity, then a hidden password twice. No password belongs in CLI arguments, scripts, source, or systemd bootstrap configuration. The command uses the normal Argon2id/password policy and administrator permissions; account/permission insertion is transactional. Existing personnel cause refusal. It exits without an HTTP server.

### Required setup after first administrator login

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

### Legacy JSON installation

Use a new database filename and explicitly identify the existing legacy-store directory:

```bash
export SBU_DATA_DIR=/var/lib/dasureco-sbu/legacy-data
/opt/dasureco-sbu/app/sbu-backend/target/release/sbu_backend --import-legacy --db /var/lib/dasureco-sbu/data/sbu.db
```

Valid Argon2 hashes are retained. Legacy plaintext is hashed for SQLite without rewriting source JSON. Invalid personnel input fails with an actionable error. The existing `json_migrated_v1` marker prevents repeat import. A populated SQLite database without its expected initialization marker is refused rather than overwritten. No changes to the initial migration are required.

## 4. Configure serving secrets and paths

Create `/etc/dasureco-sbu/backend.env` using a secure editor, with these variable names:

```dotenv
SBU_AUTH_SECRET=REPLACE_WITH_A_SECURELY_GENERATED_RANDOM_VALUE
SBU_DB_PATH=/var/lib/dasureco-sbu/data/sbu.db
SBU_DATA_DIR=/var/lib/dasureco-sbu/data
SBU_PDF_STORAGE_DIR=/var/lib/dasureco-sbu/pdf_archives
SBU_CORS_ORIGINS=https://sbu.yourdomain.com
```

Replace the signing-key placeholder with a cryptographically random value containing at least 32 bytes of text (for example a 32-byte random key encoded as 64 hex characters). Do not print it in logs or commit it. Obvious placeholders, short values, and low-diversity values are rejected; generation quality remains the operator's responsibility. Use a secret manager or a protected file, mode 600 owned by root for systemd's `EnvironmentFile`.

The Rust binary does not load `.env` or `backend.env` automatically. systemd supplies `backend.env` through `EnvironmentFile`; an interactive serving session needs those variables set in its own environment. Provisioning and recovery modes do not need a signing secret because they exit before serving HTTP. Never put signing keys in `VITE_*` settings.

Release serving refuses a missing/insecure signing key, a missing database, or a missing/relative `SBU_DB_PATH`. It refuses databases marked by development-fixture provisioning. Keep the signing key stable across normal restarts; rotation invalidates all existing tokens and requires users to sign in again.

## 5. systemd service

```ini
[Unit]
Description=DASURECO SBU Operations Backend
After=network.target

[Service]
Type=simple
User=sbuapp
Group=sbuapp
WorkingDirectory=/var/lib/dasureco-sbu
EnvironmentFile=/etc/dasureco-sbu/backend.env
ExecStart=/opt/dasureco-sbu/app/sbu-backend/target/release/sbu_backend
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/var/lib/dasureco-sbu

[Install]
WantedBy=multi-user.target
```

Save the unit as `/etc/systemd/system/dasureco-sbu.service`. Validate and start only after provisioning/restoration, ownership checks, and secret configuration:

```bash
sudo systemd-analyze verify /etc/systemd/system/dasureco-sbu.service
sudo systemctl daemon-reload
sudo systemctl enable --now dasureco-sbu
sudo systemctl status dasureco-sbu --no-pager
curl --fail --silent --show-error http://127.0.0.1:8080/api/health
```

Use `journalctl -u dasureco-sbu -n 50 --no-pager` to investigate startup errors; do not paste private logs or configuration into public tickets. Run provisioning/recovery interactively as `sbuapp` with the service stopped. Ensure the service's local timezone matches the intended DASURECO reporting timezone (normally Asia/Manila); backend reporting/scheduling uses local dates, so a default UTC VPS can differ from Windows around midnight.

Backend binding remains `127.0.0.1:8080`; never expose that port publicly. SQLite requires write access to its directory for WAL/SHM files and the lifecycle lock.

## 6. Production frontend and Nginx

From the clean approved source revision, install locked dependencies and validate before uploading only the generated `frontend/dist/`:

```powershell
npm --prefix frontend ci
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix frontend run verify:security
```

`npm run build` already runs the production-only artifact scan; `verify:security` additionally checks development rendering. Existing lint and bundle-size warnings are not deployment acceptance failures by themselves, but errors or security-scan failures must stop release.

For same-origin hosting, leave `VITE_API_URL` unset or empty in the build environment and ensure no private `.env.production` file overrides that choice. For Cloudflare Pages, set the public API origin before building (`frontend/src/config/apiConfig.ts`) and add the exact frontend origin to `SBU_CORS_ORIGINS`. Vite environment values are public; never place secrets in them.

Quick Login remains available in local Vite development. Production builds statically exclude its lazy-loaded module, all four buttons, credential labels/tooltips, and public test passwords. Do not serve Vite development or compile an artifact with development mode/environment flags for production. Permanently review/remove this development feature before final production acceptance.

Example Nginx server before TLS configuration:

```nginx
server {
    listen 80;
    server_name sbu.yourdomain.com;
    client_max_body_size 30m;
    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header CF-Connecting-IP "";
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
    root /var/www/dasureco-sbu;
    index index.html;
    location / {
        try_files $uri $uri/ /index.html;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "DENY" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    }
}
```

The example assumes Nginx receives direct client connections. If behind Cloudflare, configure trusted real-IP handling separately; never trust arbitrary client-supplied forwarding headers. Test Nginx, install a valid HTTPS certificate, and require HTTPS before user login. Cloudflare `_headers` files are not interpreted by Nginx; configure the intended production CSP/security headers on the actual host. Body limits must allow backend Excel/attendance requests (15 MB) and PDF uploads (25 MB at `/api/institutional/{category}/documents`).

## 7. Offline administrator recovery

Take a consistent backup first and stop the systemd service. Use the matching backend release:

```bash
/opt/dasureco-sbu/app/sbu-backend/target/release/sbu_backend --recover-admin --db /var/lib/dasureco-sbu/data/sbu.db
```

Confirm the resolved database path and exact active administrator username twice, then enter a new hidden password twice. Recovery opens an existing file, validates the applied migration checksum/schema, and performs no migrations. It changes only the selected administrator's password hash and password-status field, preserving all other accounts/records. It does not reactivate accounts, promote staff, or create replacement databases. With no active administrator or a mismatched schema, stop for an owner-approved recovery plan.

Restart the service and verify normal login. Password recovery alone does not revoke issued tokens; after suspected compromise, separately rotate the signing key, accepting that all sessions will need fresh login. No public HTTP recovery endpoint exists.

## 8. Development and acceptance checks

For an isolated development database, use a DEBUG binary and a new filename:

```powershell
cargo run --manifest-path sbu-backend/Cargo.toml -- --provision-dev-accounts --db "D:\SBU System\sbu-backend\data\development.db"
$env:SBU_DB_PATH = 'D:\SBU System\sbu-backend\data\development.db'
cargo run --manifest-path sbu-backend/Cargo.toml
```

Existing local accounts are never removed/reset by source cleanup. Quick Login still submits real backend authentication and enforces existing permissions and activation flags. If an account/password was changed, use normal login; do not reset operational accounts to public test values.

Before VPS acceptance, verify:

- Linux build/startup and missing-secret/missing-path refusal, using disposable databases for refusal/provisioning tests.
- HTTPS health response, normal account login, role restrictions, and inactive-account refusal.
- No development Quick Login buttons or credentials in the deployed production frontend.
- Fresh provisioning has no operational rows or unapproved master references; restored installations retain their original records.
- Financial exposes Monthly Reports and Daily Load Collection. The removed Collection Efficiency subsection should be absent. Monthly Reports year/month selection, comparison baseline, and NEA exclusion toggle remain usable with the sidebar expanded/collapsed at tablet and desktop widths.
- Sign in with a test account permitted to access one Institutional archive. Verify that the sidebar shows only that archive, opening Institutional selects it, and the API denies requests for a category outside the account's permissions.
- PDF upload/view/download and report persistence after service restart, using approved test records or a staging environment.
- Restoration from a matched SQLite/PDF backup, verified on an isolated restoration target.

Run schema migrations only as an approved deployment step; the normal serving pool still applies embedded SQLx migrations on startup. Recovery never does. Keep private backups with a reviewed retention policy; no automatic deletion command is prescribed here.

The cleanup's Windows tests do not constitute Linux or live VPS validation. Architecture-audit persistence/permission fixes remain a separate workstream. Historical credential literals remain in Git; no history rewriting or operational password rotation is performed by this task.

## 9. Updates and rollback

Keep the previously approved release artifact and a matched pre-update SQLite/PDF backup before each update. Stop writes during the backup and deployment window. Build/test a new release separately, inspect its migration changes, and switch the service/static frontend to that approved revision only after validation. Do not overwrite or delete the original private data as part of source deployment.

Application rollback and database rollback are different operations. An older executable may not understand a newer schema; do not blindly restart an old binary against a database migrated by a new release. Review schema compatibility first. If restoring data is necessary, obtain explicit approval and restore the matched backup to a separate verified target before switching runtime paths. Offline recovery requires the backend release matching the applied migration checksum. This guide does not authorize automatic database restoration or data deletion.
