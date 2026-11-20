//! Local, interactive administration. No HTTP route calls these operations.
use crate::{auth, db, models::PersonnelAccount};
use sqlx::{Connection, Row, SqliteConnection, SqlitePool, sqlite::SqliteConnectOptions};
use std::{
    fs::{File, OpenOptions},
    io::{self, Write},
    path::{Component, Path, PathBuf},
};

pub fn selected_path(path: &Path, must_exist: bool) -> Result<PathBuf, String> {
    if !path.is_absolute() || path.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err("Select an absolute SQLite path without '..' components.".into());
    }
    let parent = path
        .parent()
        .ok_or("Database needs a parent directory.")?
        .canonicalize()
        .map_err(|_| "Database parent directory must already exist.")?;
    let name = path.file_name().ok_or("Select a database filename.")?;
    if !matches!(
        path.extension().and_then(|s| s.to_str()),
        Some("db" | "sqlite" | "sqlite3")
    ) {
        return Err("Select a .db, .sqlite, or .sqlite3 file.".into());
    }
    let selected = parent.join(name);
    if let Ok(meta) = selected.symlink_metadata() {
        if meta.file_type().is_symlink() || !meta.is_file() {
            return Err("Database must be a regular file, not a symlink or directory.".into());
        }
    } else if must_exist {
        return Err("Selected database does not exist; refusing to create a replacement.".into());
    }
    Ok(selected)
}

// Held by the server for its entire lifetime and by each local administration command.
// Never unlink this file: deleting a locked file can defeat exclusion on Unix.
pub fn lock_database(path: &Path) -> Result<File, String> {
    let mut name = path.as_os_str().to_os_string();
    name.push(".sbu-lock");
    let file = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(PathBuf::from(name))
        .map_err(|_| "Cannot open database lifecycle lock.")?;
    file.try_lock()
        .map_err(|_| "Database is in use. Stop the backend/other administration command first.")?;
    Ok(file)
}

fn prompt(label: &str) -> Result<String, String> {
    print!("{label}");
    io::stdout().flush().map_err(|_| "Cannot write prompt.")?;
    let mut input = String::new();
    if io::stdin()
        .read_line(&mut input)
        .map_err(|_| "Cannot read input.")?
        == 0
    {
        return Err("Input cancelled.".into());
    }
    Ok(input.trim().to_string())
}

fn password() -> Result<String, String> {
    let first = rpassword::prompt_password("Password (hidden): ")
        .map_err(|_| "Cannot read hidden password.")?;
    let second = rpassword::prompt_password("Confirm password (hidden): ")
        .map_err(|_| "Cannot read password confirmation.")?;
    if first != second {
        return Err("Passwords do not match.".into());
    }
    let clean = auth::validate_password_policy(&first)
        .map_err(|_| "Password must be at least eight characters.")?;
    auth::hash_password(&clean).map_err(|_| "Cannot hash password.".to_string())
}

async fn insert_account(
    conn: &mut SqliteConnection,
    user: &PersonnelAccount,
    order: i64,
) -> Result<(), String> {
    sqlx::query("INSERT INTO personnel_accounts (id, sort_order, name, username, password_hash, personnel_type, contact, is_admin, is_secretary, is_active, has_password, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(&user.id).bind(order).bind(&user.name).bind(&user.username).bind(&user.password)
        .bind(&user.personnel_type).bind(&user.contact).bind(user.is_admin).bind(user.is_secretary)
        .bind(user.is_active).bind(user.has_password).bind(&user.created_at)
        .execute(&mut *conn).await.map_err(|_| "Account creation failed; transaction will be rolled back.")?;
    for (idx, tab) in user.allowed_subtabs.iter().enumerate() {
        sqlx::query("INSERT INTO personnel_allowed_subtabs (personnel_id, sort_order, subtab) VALUES (?, ?, ?)")
            .bind(&user.id).bind(idx as i64).bind(tab).execute(&mut *conn).await
            .map_err(|_| "Permission creation failed; transaction will be rolled back.")?;
    }
    Ok(())
}

pub async fn provision_empty(
    pool: &SqlitePool,
    users: &[PersonnelAccount],
    development: bool,
) -> Result<(), String> {
    let mut tx = pool
        .begin_with("BEGIN IMMEDIATE")
        .await
        .map_err(|_| "Cannot acquire provisioning transaction.")?;
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM personnel_accounts")
        .fetch_one(&mut *tx)
        .await
        .map_err(|_| "Cannot inspect personnel records.")?;
    if count != 0 {
        return Err("Personnel already exist. No accounts were changed; use normal login or offline recovery.".into());
    }
    let initialized: Option<String> =
        sqlx::query_scalar("SELECT value FROM system_meta WHERE key = 'json_migrated_v1'")
            .fetch_optional(&mut *tx)
            .await
            .map_err(|_| "Cannot inspect initialization marker.")?;
    if initialized.as_deref() != Some("1") {
        return Err("Database must be initialized before provisioning.".into());
    }
    if users.is_empty() || !users.iter().any(|u| u.is_admin && u.is_active) {
        return Err("Provisioning requires an active administrator.".into());
    }
    for (idx, user) in users.iter().enumerate() {
        insert_account(&mut tx, user, idx as i64).await?;
    }
    if development {
        sqlx::query(
            "INSERT INTO system_meta (key, value) VALUES ('development_test_accounts', '1')",
        )
        .execute(&mut *tx)
        .await
        .map_err(|_| "Cannot mark development database.")?;
    }
    tx.commit()
        .await
        .map_err(|_| "Cannot commit provisioning.".to_string())
}

// Shared by the interactive production CLI and persisted regression tests.
// Existing initialized databases hydrate first; provision_empty then refuses personnel replacement.
async fn initialize_administrator(
    pool: &SqlitePool,
    administrator: &PersonnelAccount,
) -> Result<(), String> {
    let mut state = crate::runtime_state();
    db::initialize_or_hydrate_state(pool, &mut state).await?;
    provision_empty(pool, std::slice::from_ref(administrator), false).await
}

pub async fn validate_recovery_schema(conn: &mut SqliteConnection) -> Result<(), String> {
    // Validate the applied migration checksum without running the migrator.
    let migration = sqlx::migrate!("./migrations");
    let rows =
        sqlx::query("SELECT version, checksum, success FROM _sqlx_migrations ORDER BY version")
            .fetch_all(&mut *conn)
            .await
            .map_err(|_| "Expected SQLx schema is missing; recovery does not run migrations.")?;
    if rows.len() != migration.iter().count() {
        return Err("Schema version mismatch; use the matching backend release.".into());
    }
    for (row, expected) in rows.iter().zip(migration.iter()) {
        let version: i64 = row
            .try_get("version")
            .map_err(|_| "Invalid migration metadata.")?;
        let checksum: Vec<u8> = row
            .try_get("checksum")
            .map_err(|_| "Invalid migration metadata.")?;
        let success: bool = row
            .try_get("success")
            .map_err(|_| "Invalid migration metadata.")?;
        if version != expected.version || checksum != expected.checksum.as_ref() || !success {
            return Err("Schema checksum mismatch; recovery refused.".into());
        }
    }
    sqlx::query("SELECT id, password_hash, has_password, is_admin, is_active FROM personnel_accounts LIMIT 0")
        .execute(&mut *conn).await.map_err(|_| "Personnel schema is incompatible.")?;
    let marker: Option<String> =
        sqlx::query_scalar("SELECT value FROM system_meta WHERE key = 'json_migrated_v1'")
            .fetch_optional(&mut *conn)
            .await
            .map_err(|_| "Initialization metadata missing.")?;
    if marker.as_deref() != Some("1") {
        return Err("Database is not initialized; recovery refused.".into());
    }
    Ok(())
}

pub async fn recover_password(
    conn: &mut SqliteConnection,
    username: &str,
    hash: &str,
) -> Result<(), String> {
    let mut tx = conn
        .begin_with("BEGIN IMMEDIATE")
        .await
        .map_err(|_| "Cannot lock recovery transaction.")?;
    let affected = sqlx::query("UPDATE personnel_accounts SET password_hash = ?, has_password = 1 WHERE username = ? AND is_admin = 1 AND is_active = 1")
        .bind(hash).bind(username).execute(&mut *tx).await.map_err(|_| "Password update failed.")?.rows_affected();
    if affected != 1 {
        return Err(
            "Target must be exactly one existing active administrator. No account was changed."
                .into(),
        );
    }
    tx.commit()
        .await
        .map_err(|_| "Cannot commit recovery.".to_string())
}

fn initialization_state(development: bool) -> crate::AppState {
    #[cfg(debug_assertions)]
    if development {
        let mut fixtures = crate::seed_data();
        fixtures.personnel_accounts.clear();
        return fixtures;
    }
    let _ = development;
    crate::runtime_state()
}

pub async fn run(args: &[String]) -> Result<(), String> {
    let usage = "Usage: sbu_backend (--provision-admin | --provision-dev-accounts | --import-legacy | --recover-admin) --db ABSOLUTE_PATH";
    if args.len() != 3 || args[1] != "--db" {
        return Err(usage.into());
    }
    let mode = args[0].as_str();
    if !matches!(
        mode,
        "--provision-admin" | "--provision-dev-accounts" | "--import-legacy" | "--recover-admin"
    ) {
        return Err(usage.into());
    }
    if mode == "--provision-dev-accounts" && !cfg!(debug_assertions) {
        return Err("Development account provisioning is unavailable in release builds.".into());
    }
    // The current and previous server both bind this fixed address. Holding it prevents
    // an older server without lifecycle locking from starting during administration.
    let _offline = std::net::TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 8080))
        .map_err(|_| "Stop the backend first: localhost:8080 is in use.")?;
    let path = selected_path(Path::new(&args[2]), mode == "--recover-admin")?;
    if matches!(mode, "--provision-dev-accounts" | "--import-legacy") && path.exists() {
        return Err("Development fixtures and legacy import require a new, separate database path. Existing databases are never seeded or replaced.".into());
    }
    let _lock = lock_database(&path)?;
    println!("Selected database: {}", path.display());
    if prompt("Type the complete database path to confirm: ")? != path.to_string_lossy() {
        return Err("Database path confirmation did not match; cancelled.".into());
    }
    if path.exists() && mode == "--provision-admin" {
        // Refuse before migrations or password prompting when this is an existing installation.
        let opts = SqliteConnectOptions::new()
            .filename(&path)
            .create_if_missing(false);
        let mut conn = SqliteConnection::connect_with(&opts)
            .await
            .map_err(|_| "Cannot inspect existing database.")?;
        validate_recovery_schema(&mut conn).await?;
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM personnel_accounts")
            .fetch_one(&mut conn)
            .await
            .map_err(|_| "Cannot inspect existing personnel.")?;
        conn.close()
            .await
            .map_err(|_| "Cannot close database inspection.")?;
        if count != 0 {
            return Err("Personnel already exist. Use normal login or offline recovery; provisioning was refused.".into());
        }
    }
    if mode == "--recover-admin" {
        let opts = SqliteConnectOptions::new()
            .filename(&path)
            .create_if_missing(false)
            .foreign_keys(true);
        let mut conn = SqliteConnection::connect_with(&opts)
            .await
            .map_err(|_| "Cannot open existing database.")?;
        validate_recovery_schema(&mut conn).await?;
        let username = prompt("Existing active administrator username: ")?;
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM personnel_accounts WHERE username = ? AND is_admin = 1 AND is_active = 1")
            .bind(&username).fetch_one(&mut conn).await.map_err(|_| "Cannot identify target administrator.")?;
        if count != 1 {
            return Err("Active administrator not found. No changes made.".into());
        }
        if prompt("Type the target username again to confirm: ")? != username {
            return Err("Target confirmation did not match.".into());
        }
        recover_password(&mut conn, &username, &password()?).await?;
        conn.close()
            .await
            .map_err(|_| "Cannot close recovery connection.")?;
    } else {
        let mut state = initialization_state(mode == "--provision-dev-accounts");
        if mode == "--import-legacy" {
            let data_dir = std::env::var("SBU_DATA_DIR")
                .map_err(|_| "Set SBU_DATA_DIR explicitly for legacy import.")?;
            let data_dir = PathBuf::from(data_dir);
            if !data_dir.is_absolute() || !data_dir.is_dir() {
                return Err("SBU_DATA_DIR must be an existing absolute directory.".into());
            }
            crate::load_all_stores(&mut state, &data_dir)?;
            if state.personnel_accounts.is_empty() {
                return Err("Legacy import requires valid existing personnel records.".into());
            }
        }
        // Obtain administrator input before creating any SQLite file.
        let admin = if mode == "--provision-admin" {
            let username = prompt("Administrator username: ")?;
            let name = prompt("Administrator display name: ")?;
            if username.is_empty() || name.is_empty() {
                return Err("Username and display name are required.".into());
            }
            Some(PersonnelAccount {
                id: "PERS-001".into(),
                name,
                username,
                password: password()?,
                personnel_type: "System Administrator".into(),
                contact: String::new(),
                allowed_subtabs: crate::administrator_subtabs(),
                is_admin: true,
                is_secretary: false,
                is_active: true,
                has_password: true,
                created_at: chrono::Utc::now().format("%Y-%m-%d").to_string(),
            })
        } else {
            None
        };
        let pool = db::open_sqlite_pool(&path).await?;
        let existing: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM personnel_accounts")
            .fetch_one(&pool)
            .await
            .map_err(|_| "Cannot inspect existing personnel.")?;
        if existing != 0 {
            return Err(
                "Personnel already exist. No accounts were changed; use login or offline recovery."
                    .into(),
            );
        }
        if mode == "--import-legacy" {
            let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM personnel_accounts")
                .fetch_one(&pool)
                .await
                .map_err(|_| "Cannot inspect personnel.")?;
            let marker: Option<String> =
                sqlx::query_scalar("SELECT value FROM system_meta WHERE key='json_migrated_v1'")
                    .fetch_optional(&pool)
                    .await
                    .map_err(|_| "Cannot inspect import marker.")?;
            if count != 0 || marker.is_some() {
                return Err("Legacy import only accepts a fresh, uninitialized database.".into());
            }
            db::initialize_or_hydrate_state(&pool, &mut state).await?;
        } else {
            // Never import ambient JSON during explicit provisioning.
            if let Some(admin) = admin {
                initialize_administrator(&pool, &admin).await?;
            }
            #[cfg(debug_assertions)]
            if mode == "--provision-dev-accounts" {
                db::initialize_or_hydrate_state(&pool, &mut state).await?;
                provision_empty(&pool, &crate::development_accounts::accounts(), true).await?;
            }
        }
        pool.close().await;
    }
    println!("Administration completed. No HTTP server was started; no credentials were printed.");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::AuthenticatedUser;
    use std::sync::{Arc, RwLock};

    async fn empty_database() -> (SqlitePool, crate::AppState) {
        let pool = db::open_sqlite_in_memory().await.unwrap();
        let mut state = crate::runtime_state();
        assert!(state.personnel_accounts.is_empty());
        db::initialize_or_hydrate_state(&pool, &mut state)
            .await
            .unwrap();
        (pool, state)
    }

    #[tokio::test]
    async fn production_provisioning_persists_only_admin_and_minimum_configuration() {
        let path = std::env::temp_dir().join(format!(
            "sbu-production-initialization-{}.db",
            rand::random::<u64>()
        ));
        let pool = db::open_sqlite_pool(&path).await.unwrap();
        let mut admin = crate::development_accounts::accounts().remove(0);
        admin.username = "synthetic-production-owner".into();
        admin.password = auth::hash_password("synthetic-independent-owner-fixture").unwrap();
        // Same initialization function used after interactive production password input.
        initialize_administrator(&pool, &admin).await.unwrap();
        let tables: Vec<String> = sqlx::query_scalar(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
        )
        .fetch_all(&pool)
        .await
        .unwrap();
        for table in tables {
            let expected = match table.as_str() {
                "_sqlx_migrations"
                | "system_meta"
                | "personnel_accounts"
                | "allowance_rate_config" => 1,
                "personnel_allowed_subtabs" => crate::administrator_subtabs().len() as i64,
                _ => 0,
            };
            let count: i64 = sqlx::query_scalar(&format!(
                "SELECT COUNT(*) FROM \"{}\"",
                table.replace('"', "\"\"")
            ))
            .fetch_one(&pool)
            .await
            .unwrap();
            assert_eq!(count, expected, "Unexpected persisted rows in {table}");
        }
        assert!(db::is_initialized(&pool).await.unwrap());
        assert!(!db::is_development_database(&pool).await.unwrap());
        let mut conn = pool.acquire().await.unwrap();
        validate_recovery_schema(&mut conn).await.unwrap();
        drop(conn);
        let mut loaded = crate::runtime_state();
        db::hydrate_state_from_db(&pool, &mut loaded).await.unwrap();
        assert!(loaded.institutional_docs.is_empty());
        assert_eq!(loaded.personnel_accounts[0].password, admin.password);
        assert_eq!(
            loaded.personnel_accounts[0].allowed_subtabs,
            crate::administrator_subtabs()
        );
        assert_eq!(loaded.allowance_rate_config.base_daily_rate, 0.0);
        assert_eq!(loaded.allowance_rate_config.overnight_multiplier, 1.0);
        assert_eq!(loaded.allowance_rate_config.via_gensan_multiplier, 1.0);
        assert!(loaded.allowance_rate_config.location_multipliers.is_empty());
        // Simulate a subsequent real record, then verify repeated provisioning and
        // a restarted pool preserve the existing administrator and operational data.
        let sentinel = crate::seed_data().projects.remove(0);
        db::sync_projects(&pool, std::slice::from_ref(&sentinel))
            .await
            .unwrap();
        assert!(initialize_administrator(&pool, &admin).await.is_err());
        pool.close().await;
        let reopened = db::open_sqlite_pool(&path).await.unwrap();
        let mut restarted = crate::runtime_state();
        db::initialize_or_hydrate_state(&reopened, &mut restarted)
            .await
            .unwrap();
        assert_eq!(restarted.projects.len(), 1);
        assert_eq!(restarted.projects[0].id, sentinel.id);
        assert_eq!(restarted.personnel_accounts.len(), 1);
        assert_eq!(restarted.personnel_accounts[0].password, admin.password);
        assert_eq!(restarted.personnel_accounts[0].id, admin.id);
        assert_eq!(restarted.personnel_accounts[0].is_active, admin.is_active);
        assert_eq!(restarted.personnel_accounts[0].is_admin, admin.is_admin);
        assert_eq!(
            restarted.personnel_accounts[0].allowed_subtabs,
            admin.allowed_subtabs
        );
        reopened.close().await;
        std::fs::remove_file(&path).unwrap();
        // Only this test's explicitly named temporary sidecars can be removed.
        for suffix in ["-wal", "-shm"] {
            let sidecar = PathBuf::from(format!("{}{suffix}", path.display()));
            if sidecar.exists() {
                std::fs::remove_file(sidecar).unwrap();
            }
        }
    }

    #[cfg(debug_assertions)]
    #[tokio::test]
    async fn explicit_development_initialization_keeps_fixtures_separate() {
        let pool = db::open_sqlite_in_memory().await.unwrap();
        let mut fixtures = initialization_state(true);
        assert!(!fixtures.projects.is_empty());
        assert!(!fixtures.mco_accounts.is_empty());
        assert!(!fixtures.unit_movements.is_empty());
        assert!(!fixtures.load_collections.is_empty());
        assert!(fixtures.personnel_accounts.is_empty());
        db::initialize_or_hydrate_state(&pool, &mut fixtures)
            .await
            .unwrap();
        provision_empty(&pool, &crate::development_accounts::accounts(), true)
            .await
            .unwrap();
        assert!(db::is_development_database(&pool).await.unwrap());
        let persisted: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM projects")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(persisted, fixtures.projects.len() as i64);
        assert!(initialization_state(false).projects.is_empty());
        pool.close().await;
    }

    #[tokio::test]
    async fn explicit_development_accounts_authenticate_with_normal_login_and_rbac() {
        let (pool, mut state) = empty_database().await;
        let accounts = crate::development_accounts::accounts();
        provision_empty(&pool, &accounts, true).await.unwrap();
        assert!(db::is_development_database(&pool).await.unwrap());
        db::hydrate_state_from_db(&pool, &mut state).await.unwrap();
        let state = Arc::new(RwLock::new(state));
        // This is the same real handler used by POST /api/auth/login, not a bypass.
        for user in &accounts {
            let password = if user.is_admin {
                crate::development_accounts::ADMIN_TEST_PASSWORD
            } else {
                crate::development_accounts::STAFF_TEST_PASSWORD
            };
            let response = crate::login(
                axum::extract::State(state.clone()),
                axum::http::HeaderMap::new(),
                axum::Json(crate::models::LoginPayload {
                    username: user.username.clone(),
                    password: password.into(),
                }),
            )
            .await
            .unwrap();
            assert_eq!(response.0.user.id, user.id);
            assert!(auth::verify_session_token(&response.0.token).is_ok());
            assert_eq!(
                AuthenticatedUser(response.0.user).require_admin().is_ok(),
                user.is_admin
            );
        }
        {
            state.write().unwrap().personnel_accounts[1].is_active = false;
        }
        let inactive = crate::login(
            axum::extract::State(state),
            axum::http::HeaderMap::new(),
            axum::Json(crate::models::LoginPayload {
                username: accounts[1].username.clone(),
                password: crate::development_accounts::STAFF_TEST_PASSWORD.into(),
            }),
        )
        .await;
        assert!(inactive.is_err());
        pool.close().await;
    }

    #[tokio::test]
    async fn quick_login_accounts_use_real_http_auth_and_protected_routes() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        async fn request(
            address: std::net::SocketAddr,
            method: &str,
            path: &str,
            body: &str,
            token: &str,
        ) -> String {
            let mut stream = tokio::net::TcpStream::connect(address).await.unwrap();
            let headers = format!(
                "{method} {path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nAuthorization: Bearer {token}\r\nContent-Length: {}\r\n\r\n{body}",
                body.len()
            );
            stream.write_all(headers.as_bytes()).await.unwrap();
            let mut response = Vec::new();
            stream.read_to_end(&mut response).await.unwrap();
            String::from_utf8(response).unwrap()
        }
        let (pool, mut state) = empty_database().await;
        let accounts = crate::development_accounts::accounts();
        provision_empty(&pool, &accounts, true).await.unwrap();
        db::hydrate_state_from_db(&pool, &mut state).await.unwrap();
        let state = Arc::new(RwLock::new(state));
        let listener = tokio::net::TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0))
            .await
            .unwrap();
        let address = listener.local_addr().unwrap();
        let router = crate::build_app_router(state.clone());
        let server = tokio::spawn(async move {
            axum::serve(listener, router).await.unwrap();
        });
        for user in &accounts {
            let password = if user.is_admin {
                crate::development_accounts::ADMIN_TEST_PASSWORD
            } else {
                crate::development_accounts::STAFF_TEST_PASSWORD
            };
            let body =
                serde_json::json!({"username": user.username, "password": password}).to_string();
            let response = request(address, "POST", "/api/auth/login", &body, "").await;
            assert!(
                response.starts_with("HTTP/1.1 200"),
                "Synthetic account login failed"
            );
            let session: serde_json::Value =
                serde_json::from_str(response.split_once("\r\n\r\n").unwrap().1).unwrap();
            assert!(session["user"].get("password").is_none());
            let token = session["token"].as_str().unwrap();
            let protected = request(address, "GET", "/api/admin/personnel", "", token).await;
            assert!(
                protected.starts_with(if user.is_admin {
                    "HTTP/1.1 200"
                } else {
                    "HTTP/1.1 403"
                }),
                "Administrator route permission changed"
            );
        }
        state.write().unwrap().personnel_accounts[1].is_active = false;
        let body = serde_json::json!({"username": accounts[1].username, "password": crate::development_accounts::STAFF_TEST_PASSWORD}).to_string();
        let response = request(address, "POST", "/api/auth/login", &body, "").await;
        assert!(response.starts_with("HTTP/1.1 403"));
        server.abort();
        let _ = server.await;
        pool.close().await;
    }

    #[tokio::test]
    async fn duplicate_and_concurrent_provisioning_preserve_existing_hashes_and_permissions() {
        let (pool, mut state) = empty_database().await;
        let accounts = crate::development_accounts::accounts();
        let (first, second) = tokio::join!(
            provision_empty(&pool, &accounts, false),
            provision_empty(&pool, &accounts, false)
        );
        assert_ne!(first.is_ok(), second.is_ok());
        assert!(provision_empty(&pool, &accounts, false).await.is_err());
        db::hydrate_state_from_db(&pool, &mut state).await.unwrap();
        for (stored, original) in state.personnel_accounts.iter().zip(&accounts) {
            assert_eq!(stored.id, original.id);
            assert_eq!(stored.password, original.password);
            assert_eq!(stored.allowed_subtabs, original.allowed_subtabs);
            assert_eq!(stored.is_admin, original.is_admin);
            assert_eq!(stored.is_active, original.is_active);
        }
        pool.close().await;
    }

    #[tokio::test]
    async fn owner_selected_admin_and_permissions_are_created_atomically() {
        let (pool, mut state) = empty_database().await;
        let mut admin = crate::development_accounts::accounts().remove(0);
        admin.username = "synthetic-owner-selected".into();
        admin.password = auth::hash_password("synthetic-owner-password-fixture").unwrap();
        let mut invalid = admin.clone();
        invalid
            .allowed_subtabs
            .push(invalid.allowed_subtabs[0].clone());
        assert!(provision_empty(&pool, &[invalid], false).await.is_err());
        let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM personnel_accounts")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(count, 0);
        provision_empty(&pool, &[admin.clone()], false)
            .await
            .unwrap();
        assert!(!db::is_development_database(&pool).await.unwrap());
        db::hydrate_state_from_db(&pool, &mut state).await.unwrap();
        assert_eq!(state.personnel_accounts.len(), 1);
        assert_eq!(state.personnel_accounts[0].password, admin.password);
        assert_eq!(
            state.personnel_accounts[0].allowed_subtabs,
            crate::administrator_subtabs()
        );
        pool.close().await;
    }

    #[tokio::test]
    async fn offline_recovery_changes_only_target_password_fields_and_rejects_staff() {
        let (pool, mut state) = empty_database().await;
        let accounts = crate::development_accounts::accounts();
        provision_empty(&pool, &accounts, false).await.unwrap();
        let mut conn = pool.acquire().await.unwrap();
        validate_recovery_schema(&mut conn).await.unwrap();
        let new_hash = auth::hash_password("synthetic-recovery-fixture-only").unwrap();
        assert!(
            recover_password(&mut conn, &accounts[1].username, &new_hash)
                .await
                .is_err()
        );
        recover_password(&mut conn, &accounts[0].username, &new_hash)
            .await
            .unwrap();
        drop(conn);
        db::hydrate_state_from_db(&pool, &mut state).await.unwrap();
        for (idx, stored) in state.personnel_accounts.iter().enumerate() {
            let original = &accounts[idx];
            assert_eq!(
                stored.password,
                if idx == 0 {
                    &new_hash
                } else {
                    &original.password
                }
                .to_string()
            );
            assert_eq!(
                serde_json::to_value(stored).unwrap(),
                serde_json::to_value(original).unwrap()
            );
        }
        pool.close().await;
    }

    #[tokio::test]
    async fn recovery_does_not_initialize_an_unknown_schema() {
        let mut conn =
            SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(":memory:"))
                .await
                .unwrap();
        assert!(validate_recovery_schema(&mut conn).await.is_err());
        let count: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM sqlite_master WHERE type='table'")
                .fetch_one(&mut conn)
                .await
                .unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn explicit_paths_and_lifecycle_locks_reject_unsafe_or_concurrent_use() {
        assert!(selected_path(Path::new("relative.db"), false).is_err());
        let path =
            std::env::temp_dir().join(format!("sbu-security-lock-{}.db", rand::random::<u64>()));
        assert!(selected_path(&path, true).is_err());
        let first = lock_database(&path).unwrap();
        assert!(lock_database(&path).is_err());
        drop(first);
        let second = lock_database(&path).unwrap();
        drop(second);
        let mut lock = path.as_os_str().to_os_string();
        lock.push(".sbu-lock");
        std::fs::remove_file(PathBuf::from(lock)).unwrap();
    }

    #[tokio::test]
    async fn missing_import_marker_never_authorizes_overwriting_populated_sqlite() {
        let (pool, mut state) = empty_database().await;
        sqlx::query("DELETE FROM system_meta WHERE key='json_migrated_v1'")
            .execute(&pool)
            .await
            .unwrap();
        assert!(
            db::initialize_or_hydrate_state(&pool, &mut state)
                .await
                .is_err()
        );
        let projects: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM projects")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert_eq!(projects, state.projects.len() as i64);
    }

    #[test]
    fn legacy_personnel_validation_preserves_source_and_rejects_invalid_input() {
        let path = std::env::temp_dir().join(format!(
            "sbu-security-personnel-{}.json",
            rand::random::<u64>()
        ));
        let original = crate::seed_data();
        let snapshot = crate::build_personnel_snapshot(&original);
        let bytes = serde_json::to_vec(&snapshot).unwrap();
        std::fs::write(&path, &bytes).unwrap();
        let mut loaded = crate::runtime_state();
        crate::load_personnel_store(&mut loaded, &path).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), bytes);
        for (stored, before) in loaded
            .personnel_accounts
            .iter()
            .zip(&original.personnel_accounts)
        {
            assert_eq!(stored.password, before.password);
            assert_eq!(stored.id, before.id);
            assert_eq!(stored.allowed_subtabs, before.allowed_subtabs);
        }
        let mut duplicate = snapshot.clone();
        duplicate
            .personnel_accounts
            .push(duplicate.personnel_accounts[0].clone());
        std::fs::write(&path, serde_json::to_vec(&duplicate).unwrap()).unwrap();
        assert!(crate::load_personnel_store(&mut loaded, &path).is_err());
        std::fs::write(&path, b"not valid JSON").unwrap();
        assert!(crate::load_personnel_store(&mut loaded, &path).is_err());
        // Failed validation did not replace the previously loaded accounts.
        assert_eq!(
            loaded.personnel_accounts.len(),
            original.personnel_accounts.len()
        );
        std::fs::remove_file(&path).unwrap();
    }
}
