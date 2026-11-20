use crate::models::*;
use crate::{sync_report_minutes_to_institutional_docs, AppState};
use serde::Serialize;
use sqlx::{
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous},
    Row, Sqlite, SqlitePool, Transaction,
};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub fn resolve_db_path() -> PathBuf {
    if let Ok(raw) = std::env::var("SBU_DB_PATH") {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    crate::storage::resolve_data_dir().join("sbu.db")
}

pub async fn is_initialized(pool: &SqlitePool) -> Result<bool, String> {
    let marker: Option<String> = sqlx::query_scalar("SELECT value FROM system_meta WHERE key='json_migrated_v1'")
        .fetch_optional(pool).await.map_err(|e| db_err("read initialization marker", e))?;
    Ok(marker.as_deref() == Some("1"))
}

pub async fn is_development_database(pool: &SqlitePool) -> Result<bool, String> {
    let marker: Option<String> = sqlx::query_scalar("SELECT value FROM system_meta WHERE key='development_test_accounts'")
        .fetch_optional(pool).await.map_err(|e| db_err("read development marker", e))?;
    Ok(marker.as_deref() == Some("1"))
}

pub async fn open_sqlite_pool(path: &Path) -> Result<SqlitePool, String> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|err| {
                format!(
                    "Failed to create SQLite directory '{}': {}",
                    parent.display(),
                    err
                )
            })?;
        }
    }

    let opts = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .synchronous(SqliteSynchronous::Normal)
        .foreign_keys(true)
        .busy_timeout(Duration::from_secs(5));

    let pool = SqlitePoolOptions::new()
        .max_connections(8)
        .connect_with(opts)
        .await
        .map_err(|err| format!("Failed to open SQLite database '{}': {}", path.display(), err))?;

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .map_err(|err| format!("Failed to run SQLite migrations: {}", err))?;

    Ok(pool)
}

#[cfg(test)]
pub async fn open_sqlite_in_memory() -> Result<SqlitePool, String> {
    let opts = SqliteConnectOptions::new()
        .filename(":memory:")
        .create_if_missing(true)
        .foreign_keys(true);

    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(opts)
        .await
        .map_err(|err| format!("Failed to open in-memory SQLite DB: {}", err))?;

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .map_err(|err| format!("Failed to run SQLite migrations: {}", err))?;

    Ok(pool)
}

fn db_err(context: &str, err: sqlx::Error) -> String {
    format!("[db] {}: {}", context, err)
}

fn json_string<T: Serialize>(value: &T, context: &str) -> Result<String, String> {
    serde_json::to_string(value).map_err(|err| format!("[db] JSON encode {}: {}", context, err))
}

fn parse_json<T: for<'de> serde::Deserialize<'de>>(raw: &str, context: &str) -> Result<T, String> {
    serde_json::from_str(raw).map_err(|err| format!("[db] JSON decode {}: {}", context, err))
}

async fn set_sequence_counters_tx(
    tx: &mut Transaction<'_, Sqlite>,
    kind: &str,
    counters: &HashMap<u32, u32>,
) -> Result<(), String> {
    sqlx::query("DELETE FROM sequence_counters WHERE kind = ?")
        .bind(kind)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear sequence_counters", e))?;

    for (&year, &seq) in counters {
        sqlx::query("INSERT INTO sequence_counters (kind, year, seq) VALUES (?, ?, ?)")
            .bind(kind)
            .bind(year as i64)
            .bind(seq as i64)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert sequence_counters", e))?;
    }
    Ok(())
}

async fn load_sequence_counters(pool: &SqlitePool, kind: &str) -> Result<HashMap<u32, u32>, String> {
    let rows = sqlx::query("SELECT year, seq FROM sequence_counters WHERE kind = ?")
        .bind(kind)
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("load sequence_counters", e))?;
    let mut map = HashMap::new();
    for r in rows {
        let year = r.try_get::<i64, _>("year").map_err(|e| db_err("seq year", e))?;
        let seq = r.try_get::<i64, _>("seq").map_err(|e| db_err("seq val", e))?;
        if year >= 0 && seq >= 0 {
            map.insert(year as u32, seq as u32);
        }
    }
    Ok(map)
}

// ==========================================
// Startup Init (One-time JSON Auto-Import + Hydrate)
// ==========================================

pub async fn initialize_or_hydrate_state(
    pool: &SqlitePool,
    state: &mut AppState,
) -> Result<(), String> {
    let migrated: Option<String> =
        sqlx::query_scalar("SELECT value FROM system_meta WHERE key = 'json_migrated_v1'")
            .fetch_optional(pool)
            .await
            .map_err(|e| db_err("check json_migrated_v1", e))?;

    if migrated.as_deref() != Some("1") {
        let mut tx = pool.begin().await.map_err(|e| db_err("begin initial migration", e))?;

        // A missing marker is not permission to overwrite an existing SQLite installation.
        let tables: Vec<String> = sqlx::query_scalar("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_sqlx_%'")
            .fetch_all(&mut *tx).await.map_err(|e| db_err("inspect uninitialized database", e))?;
        for table in tables {
            let quoted = table.replace('"', "\"\"");
            let populated: i64 = sqlx::query_scalar(&format!("SELECT EXISTS(SELECT 1 FROM \"{}\" LIMIT 1)", quoted))
                .fetch_one(&mut *tx).await.map_err(|e| db_err("inspect existing data", e))?;
            if populated != 0 {
                return Err("SQLite contains data but its initialization marker is missing. Restore/verify the database; automatic replacement is refused.".into());
            }
        }

        write_personnel_types_tx(&mut tx, &state.personnel_types).await?;
        write_personnel_accounts_tx(&mut tx, &state.personnel_accounts).await?;
        write_project_batches_tx(&mut tx, &state.project_batches).await?;
        write_barangays_tx(&mut tx, &state.barangays_list).await?;
        write_projects_tx(&mut tx, &state.projects).await?;
        write_mco_accounts_tx(&mut tx, &state.mco_accounts).await?;
        write_service_memos_tx(&mut tx, &state.service_memos).await?;
        write_unit_movements_tx(&mut tx, &state.unit_movements).await?;
        write_barangay_visits_tx(&mut tx, &state.barangay_visits).await?;

        let travel_snap = FieldTravelStoreSnapshot {
            travel_schedules: state.travel_schedules.clone(),
            travel_sequence_counters: state.travel_sequence_counters.clone(),
            travel_requests: state.travel_requests.clone(),
            ta_sequence_counters: state.ta_sequence_counters.clone(),
            allowance_rate_config: Some(state.allowance_rate_config.clone()),
        };
        write_field_travel_tx(&mut tx, &travel_snap).await?;

        write_all_account_status_tx(&mut tx, &state.account_status_snapshots).await?;
        write_load_collections_tx(&mut tx, &state.load_collections).await?;
        write_monthly_reports_tx(&mut tx, &state.monthly_reports).await?;

        let del_snap = DeliverablesStoreSnapshot {
            deliverables: state.deliverables.clone(),
            sequence_counters: state.deliverable_sequence_counters.clone(),
        };
        write_deliverables_tx(&mut tx, &del_snap).await?;

        let task_snap = AssignedTasksStoreSnapshot {
            tasks: state.assigned_tasks.clone(),
            sequence_counters: state.assigned_task_sequence_counters.clone(),
        };
        write_assigned_tasks_tx(&mut tx, &task_snap).await?;
        write_institutional_pdfs_tx(&mut tx, &state.institutional_pdfs).await?;

        sqlx::query("INSERT OR REPLACE INTO system_meta (key, value) VALUES ('json_migrated_v1', '1')")
            .execute(&mut *tx)
            .await
            .map_err(|e| db_err("mark json_migrated_v1", e))?;

        tx.commit().await.map_err(|e| db_err("commit initial migration", e))?;
        eprintln!(
            "[db] Imported initial state into SQLite ({} personnel, {} memos, {} account-status snapshots, {} monthly reports)",
            state.personnel_accounts.len(),
            state.service_memos.len(),
            state.account_status_snapshots.len(),
            state.monthly_reports.len(),
        );
    } else {
        hydrate_state_from_db(pool, state).await?;
    }

    state.db_pool = Some(pool.clone());
    Ok(())
}

pub async fn hydrate_state_from_db(pool: &SqlitePool, state: &mut AppState) -> Result<(), String> {
    state.personnel_types = read_personnel_types(pool).await?;
    state.personnel_accounts = read_personnel_accounts(pool).await?;
    state.project_batches = read_project_batches(pool).await?;
    state.barangays_list = read_barangays(pool).await?;
    state.projects = read_projects(pool).await?;
    state.mco_accounts = read_mco_accounts(pool).await?;
    state.service_memos = read_service_memos(pool).await?;
    state.unit_movements = read_unit_movements(pool).await?;
    state.barangay_visits = read_barangay_visits(pool).await?;

    let (schedules, travel_counters, requests, ta_counters, rate_cfg) =
        read_field_travel(pool).await?;
    state.travel_schedules = schedules;
    state.travel_sequence_counters = travel_counters;
    state.travel_requests = requests;
    state.ta_sequence_counters = ta_counters;
    if let Some(cfg) = rate_cfg {
        state.allowance_rate_config = cfg;
    }

    state.account_status_snapshots = read_all_account_status(pool).await?;
    state.load_collections = read_load_collections(pool).await?;
    state.monthly_reports = read_monthly_reports(pool).await?;
    for report in &state.monthly_reports {
        sync_report_minutes_to_institutional_docs(&mut state.institutional_docs, report);
    }

    let (deliverables, del_counters) = read_deliverables(pool).await?;
    state.deliverables = deliverables;
    state.deliverable_sequence_counters = del_counters;

    let (tasks, task_counters) = read_assigned_tasks(pool).await?;
    state.assigned_tasks = tasks;
    state.assigned_task_sequence_counters = task_counters;

    state.institutional_pdfs = read_institutional_pdfs(pool).await?;
    Ok(())
}

// ==========================================
// Personnel Types & Accounts
// ==========================================

async fn write_personnel_types_tx(
    tx: &mut Transaction<'_, Sqlite>,
    items: &[PersonnelType],
) -> Result<(), String> {
    sqlx::query("DELETE FROM personnel_types")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear personnel_types", e))?;
    for (idx, pt) in items.iter().enumerate() {
        sqlx::query(
            "INSERT INTO personnel_types (id, sort_order, name, category, is_system_default) VALUES (?, ?, ?, ?, ?)",
        )
        .bind(&pt.id)
        .bind(idx as i64)
        .bind(&pt.name)
        .bind(&pt.category)
        .bind(if pt.is_system_default { 1i64 } else { 0i64 })
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert personnel_type", e))?;
    }
    Ok(())
}

pub async fn sync_personnel_types(pool: &SqlitePool, items: &[PersonnelType]) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin personnel_types", e))?;
    write_personnel_types_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit personnel_types", e))
}

async fn read_personnel_types(pool: &SqlitePool) -> Result<Vec<PersonnelType>, String> {
    let rows = sqlx::query(
        "SELECT id, name, category, is_system_default FROM personnel_types ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read personnel_types", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(PersonnelType {
            id: r.try_get("id").map_err(|e| db_err("pt.id", e))?,
            name: r.try_get("name").map_err(|e| db_err("pt.name", e))?,
            category: r.try_get("category").map_err(|e| db_err("pt.category", e))?,
            is_system_default: r
                .try_get::<i64, _>("is_system_default")
                .map_err(|e| db_err("pt.default", e))?
                != 0,
        });
    }
    Ok(out)
}

async fn write_personnel_accounts_tx(
    tx: &mut Transaction<'_, Sqlite>,
    accounts: &[PersonnelAccount],
) -> Result<(), String> {
    sqlx::query("DELETE FROM personnel_accounts")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear personnel_accounts", e))?;

    for (idx, acc) in accounts.iter().enumerate() {
        sqlx::query(
            "INSERT INTO personnel_accounts (id, sort_order, name, username, password_hash, personnel_type, contact, is_admin, is_secretary, is_active, has_password, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&acc.id)
        .bind(idx as i64)
        .bind(&acc.name)
        .bind(&acc.username)
        .bind(&acc.password)
        .bind(&acc.personnel_type)
        .bind(&acc.contact)
        .bind(if acc.is_admin { 1i64 } else { 0i64 })
        .bind(if acc.is_secretary { 1i64 } else { 0i64 })
        .bind(if acc.is_active { 1i64 } else { 0i64 })
        .bind(if acc.has_password { 1i64 } else { 0i64 })
        .bind(&acc.created_at)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert personnel_account", e))?;

        let mut seen = std::collections::HashSet::new();
        for (s_idx, sub) in acc.allowed_subtabs.iter().enumerate() {
            if seen.insert(sub.as_str()) {
                sqlx::query(
                    "INSERT INTO personnel_allowed_subtabs (personnel_id, sort_order, subtab) VALUES (?, ?, ?)",
                )
                .bind(&acc.id)
                .bind(s_idx as i64)
                .bind(sub)
                .execute(&mut **tx)
                .await
                .map_err(|e| db_err("insert personnel_allowed_subtab", e))?;
            }
        }
    }
    Ok(())
}

pub async fn sync_personnel_accounts(
    pool: &SqlitePool,
    accounts: &[PersonnelAccount],
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin personnel_accounts", e))?;
    write_personnel_accounts_tx(&mut tx, accounts).await?;
    tx.commit().await.map_err(|e| db_err("commit personnel_accounts", e))
}

async fn read_personnel_accounts(pool: &SqlitePool) -> Result<Vec<PersonnelAccount>, String> {
    let sub_rows = sqlx::query(
        "SELECT personnel_id, subtab FROM personnel_allowed_subtabs ORDER BY personnel_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read personnel_allowed_subtabs", e))?;
    let mut subtabs_by_id: HashMap<String, Vec<String>> = HashMap::new();
    for r in sub_rows {
        let pid: String = r.try_get("personnel_id").map_err(|e| db_err("sub.pid", e))?;
        let sub: String = r.try_get("subtab").map_err(|e| db_err("sub.val", e))?;
        subtabs_by_id.entry(pid).or_default().push(sub);
    }

    let rows = sqlx::query(
        "SELECT id, name, username, password_hash, personnel_type, contact, is_admin, is_secretary, is_active, has_password, created_at FROM personnel_accounts ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read personnel_accounts", e))?;

    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        let id: String = r.try_get("id").map_err(|e| db_err("acc.id", e))?;
        let password: String = r.try_get("password_hash").map_err(|e| db_err("acc.pw", e))?;
        let has_pw = r.try_get::<i64, _>("has_password").map_err(|e| db_err("acc.hpw", e))? != 0
            && !password.is_empty();
        let allowed_subtabs = subtabs_by_id.remove(&id).unwrap_or_default();
        out.push(PersonnelAccount {
            id,
            name: r.try_get("name").map_err(|e| db_err("acc.name", e))?,
            username: r.try_get("username").map_err(|e| db_err("acc.uname", e))?,
            password,
            personnel_type: r.try_get("personnel_type").map_err(|e| db_err("acc.pt", e))?,
            contact: r.try_get("contact").map_err(|e| db_err("acc.contact", e))?,
            allowed_subtabs,
            is_admin: r.try_get::<i64, _>("is_admin").map_err(|e| db_err("acc.adm", e))? != 0,
            is_secretary: r.try_get::<i64, _>("is_secretary").map_err(|e| db_err("acc.sec", e))? != 0,
            is_active: r.try_get::<i64, _>("is_active").map_err(|e| db_err("acc.act", e))? != 0,
            has_password: has_pw,
            created_at: r.try_get("created_at").map_err(|e| db_err("acc.ca", e))?,
        });
    }
    Ok(out)
}

// ==========================================
// Batches, Barangays, Projects, MCO Accounts
// ==========================================

async fn write_project_batches_tx(
    tx: &mut Transaction<'_, Sqlite>,
    items: &[ProjectBatch],
) -> Result<(), String> {
    sqlx::query("DELETE FROM project_batches")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear project_batches", e))?;
    for (idx, b) in items.iter().enumerate() {
        sqlx::query("INSERT INTO project_batches (id, sort_order, name, description) VALUES (?, ?, ?, ?)")
            .bind(&b.id)
            .bind(idx as i64)
            .bind(&b.name)
            .bind(&b.description)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert project_batch", e))?;
    }
    Ok(())
}

pub async fn sync_project_batches(pool: &SqlitePool, items: &[ProjectBatch]) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin project_batches", e))?;
    write_project_batches_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit project_batches", e))
}

async fn read_project_batches(pool: &SqlitePool) -> Result<Vec<ProjectBatch>, String> {
    let rows = sqlx::query("SELECT id, name, description FROM project_batches ORDER BY sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read project_batches", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(ProjectBatch {
            id: r.try_get("id").map_err(|e| db_err("pb.id", e))?,
            name: r.try_get("name").map_err(|e| db_err("pb.name", e))?,
            description: r.try_get("description").map_err(|e| db_err("pb.desc", e))?,
        });
    }
    Ok(out)
}

async fn write_barangays_tx(
    tx: &mut Transaction<'_, Sqlite>,
    items: &[BarangayItem],
) -> Result<(), String> {
    sqlx::query("DELETE FROM barangays")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear barangays", e))?;
    for (idx, b) in items.iter().enumerate() {
        sqlx::query("INSERT INTO barangays (id, sort_order, name, municipality) VALUES (?, ?, ?, ?)")
            .bind(&b.id)
            .bind(idx as i64)
            .bind(&b.name)
            .bind(&b.municipality)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert barangay", e))?;
    }
    Ok(())
}

pub async fn sync_barangays(pool: &SqlitePool, items: &[BarangayItem]) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin barangays", e))?;
    write_barangays_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit barangays", e))
}

async fn read_barangays(pool: &SqlitePool) -> Result<Vec<BarangayItem>, String> {
    let rows = sqlx::query("SELECT id, name, municipality FROM barangays ORDER BY sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read barangays", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(BarangayItem {
            id: r.try_get("id").map_err(|e| db_err("bgy.id", e))?,
            name: r.try_get("name").map_err(|e| db_err("bgy.name", e))?,
            municipality: r.try_get("municipality").map_err(|e| db_err("bgy.muni", e))?,
        });
    }
    Ok(out)
}

async fn write_projects_tx(tx: &mut Transaction<'_, Sqlite>, items: &[Project]) -> Result<(), String> {
    sqlx::query("DELETE FROM projects")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear projects", e))?;
    for (idx, p) in items.iter().enumerate() {
        sqlx::query(
            "INSERT INTO projects (id, sort_order, name, location, capacity_kwp, date_implemented, batch, status, active_mco_count, active_agents, collection_efficiency) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&p.id)
        .bind(idx as i64)
        .bind(&p.name)
        .bind(&p.location)
        .bind(p.capacity_kwp)
        .bind(&p.date_implemented)
        .bind(&p.batch)
        .bind(&p.status)
        .bind(p.active_mco_count as i64)
        .bind(p.active_agents as i64)
        .bind(p.collection_efficiency)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert project", e))?;
    }
    Ok(())
}

pub async fn sync_projects(pool: &SqlitePool, items: &[Project]) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin projects", e))?;
    write_projects_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit projects", e))
}

async fn read_projects(pool: &SqlitePool) -> Result<Vec<Project>, String> {
    let rows = sqlx::query(
        "SELECT id, name, location, capacity_kwp, date_implemented, batch, status, active_mco_count, active_agents, collection_efficiency FROM projects ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read projects", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(Project {
            id: r.try_get("id").map_err(|e| db_err("prj.id", e))?,
            name: r.try_get("name").map_err(|e| db_err("prj.name", e))?,
            location: r.try_get("location").map_err(|e| db_err("prj.loc", e))?,
            capacity_kwp: r.try_get("capacity_kwp").map_err(|e| db_err("prj.kwp", e))?,
            date_implemented: r.try_get("date_implemented").map_err(|e| db_err("prj.date", e))?,
            batch: r.try_get("batch").map_err(|e| db_err("prj.batch", e))?,
            status: r.try_get("status").map_err(|e| db_err("prj.status", e))?,
            active_mco_count: r.try_get::<i64, _>("active_mco_count").map_err(|e| db_err("prj.mco", e))?.max(0) as u32,
            active_agents: r.try_get::<i64, _>("active_agents").map_err(|e| db_err("prj.ag", e))?.max(0) as u32,
            collection_efficiency: r.try_get("collection_efficiency").map_err(|e| db_err("prj.eff", e))?,
        });
    }
    Ok(out)
}

async fn write_mco_accounts_tx(
    tx: &mut Transaction<'_, Sqlite>,
    items: &[McoAccount],
) -> Result<(), String> {
    sqlx::query("DELETE FROM mco_accounts")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear mco_accounts", e))?;
    for (idx, a) in items.iter().enumerate() {
        sqlx::query(
            "INSERT INTO mco_accounts (id, sort_order, account_number, full_name, barangay, municipality, project_batch, project_name, system_type, status, monthly_due, outstanding_balance, last_payment_date, agent_assigned) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&a.id)
        .bind(idx as i64)
        .bind(&a.account_number)
        .bind(&a.full_name)
        .bind(&a.barangay)
        .bind(&a.municipality)
        .bind(&a.project_batch)
        .bind(&a.project_name)
        .bind(&a.system_type)
        .bind(&a.status)
        .bind(a.monthly_due)
        .bind(a.outstanding_balance)
        .bind(&a.last_payment_date)
        .bind(&a.agent_assigned)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert mco_account", e))?;
    }
    Ok(())
}

pub async fn sync_mco_accounts(pool: &SqlitePool, items: &[McoAccount]) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin mco_accounts", e))?;
    write_mco_accounts_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit mco_accounts", e))
}

async fn read_mco_accounts(pool: &SqlitePool) -> Result<Vec<McoAccount>, String> {
    let rows = sqlx::query(
        "SELECT id, account_number, full_name, barangay, municipality, project_batch, project_name, system_type, status, monthly_due, outstanding_balance, last_payment_date, agent_assigned FROM mco_accounts ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read mco_accounts", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(McoAccount {
            id: r.try_get("id").map_err(|e| db_err("mco.id", e))?,
            account_number: r.try_get("account_number").map_err(|e| db_err("mco.num", e))?,
            full_name: r.try_get("full_name").map_err(|e| db_err("mco.name", e))?,
            barangay: r.try_get("barangay").map_err(|e| db_err("mco.bgy", e))?,
            municipality: r.try_get("municipality").map_err(|e| db_err("mco.muni", e))?,
            project_batch: r.try_get("project_batch").map_err(|e| db_err("mco.batch", e))?,
            project_name: r.try_get("project_name").map_err(|e| db_err("mco.pname", e))?,
            system_type: r.try_get("system_type").map_err(|e| db_err("mco.sys", e))?,
            status: r.try_get("status").map_err(|e| db_err("mco.st", e))?,
            monthly_due: r.try_get("monthly_due").map_err(|e| db_err("mco.due", e))?,
            outstanding_balance: r.try_get("outstanding_balance").map_err(|e| db_err("mco.bal", e))?,
            last_payment_date: r.try_get("last_payment_date").map_err(|e| db_err("mco.lpd", e))?,
            agent_assigned: r.try_get("agent_assigned").map_err(|e| db_err("mco.ag", e))?,
        });
    }
    Ok(out)
}

// ==========================================
// Service Memos, Unit Movements, Barangay Visits
// ==========================================

async fn write_service_memos_tx(
    tx: &mut Transaction<'_, Sqlite>,
    memos: &[ServiceMemo],
) -> Result<(), String> {
    sqlx::query("DELETE FROM service_memos")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear service_memos", e))?;

    for (idx, m) in memos.iter().enumerate() {
        let paid_i64 = m.is_paid.map(|b| if b { 1i64 } else { 0i64 });
        sqlx::query(
            "INSERT INTO service_memos (id, sort_order, memo_number, memo_type, title, incident_description, project_batch, priority, units_for_inspection, date_created, date_attended, status, findings_operational, findings_tampered, findings_battery_replacement, findings_unit_replacement, findings_fire_damaged, findings_other, findings_notes, contractor_fee, contractor_receipt_no, is_paid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&m.id)
        .bind(idx as i64)
        .bind(&m.memo_number)
        .bind(&m.memo_type)
        .bind(&m.title)
        .bind(&m.incident_description)
        .bind(&m.project_batch)
        .bind(&m.priority)
        .bind(m.units_for_inspection as i64)
        .bind(&m.date_created)
        .bind(&m.date_attended)
        .bind(&m.status)
        .bind(m.findings_operational as i64)
        .bind(m.findings_tampered as i64)
        .bind(m.findings_battery_replacement as i64)
        .bind(m.findings_unit_replacement as i64)
        .bind(m.findings_fire_damaged as i64)
        .bind(m.findings_other as i64)
        .bind(&m.findings_notes)
        .bind(m.contractor_fee)
        .bind(&m.contractor_receipt_no)
        .bind(paid_i64)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert service_memo", e))?;

        for (p_idx, p) in m.assigned_personnel.iter().enumerate() {
            sqlx::query("INSERT INTO service_memo_assigned_personnel (memo_id, sort_order, person_name) VALUES (?, ?, ?)")
                .bind(&m.id)
                .bind(p_idx as i64)
                .bind(p)
                .execute(&mut **tx)
                .await
                .map_err(|e| db_err("insert memo personnel", e))?;
        }

        for (b_idx, b) in m.barangays.iter().enumerate() {
            sqlx::query("INSERT INTO service_memo_barangays (memo_id, sort_order, barangay) VALUES (?, ?, ?)")
                .bind(&m.id)
                .bind(b_idx as i64)
                .bind(b)
                .execute(&mut **tx)
                .await
                .map_err(|e| db_err("insert memo barangay", e))?;
        }

        for (r_idx, req) in m.nature_of_request.iter().enumerate() {
            sqlx::query("INSERT INTO service_memo_requests (memo_id, sort_order, request_item) VALUES (?, ?, ?)")
                .bind(&m.id)
                .bind(r_idx as i64)
                .bind(req)
                .execute(&mut **tx)
                .await
                .map_err(|e| db_err("insert memo request", e))?;
        }

        for (ph_idx, ph) in m.proof_photos.iter().enumerate() {
            sqlx::query(
                "INSERT INTO service_memo_proof_photos (id, memo_id, unit_finding_id, sort_order, label, photo_url, timestamp) VALUES (?, ?, NULL, ?, ?, ?, ?)",
            )
            .bind(&ph.id)
            .bind(&m.id)
            .bind(ph_idx as i64)
            .bind(&ph.label)
            .bind(&ph.photo_url)
            .bind(&ph.timestamp)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert memo photo", e))?;
        }

        for (u_idx, u) in m.unit_findings.iter().enumerate() {
            sqlx::query(
                "INSERT INTO service_memo_unit_findings (id, memo_id, sort_order, finding_category, owner_name, item_inspected, item_other_specify, serial_number, location, remarks, recorded_by, recorded_at, inspection_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&u.id)
            .bind(&m.id)
            .bind(u_idx as i64)
            .bind(&u.finding_category)
            .bind(&u.owner_name)
            .bind(&u.item_inspected)
            .bind(&u.item_other_specify)
            .bind(&u.serial_number)
            .bind(&u.location)
            .bind(&u.remarks)
            .bind(&u.recorded_by)
            .bind(&u.recorded_at)
            .bind(&u.inspection_date)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert unit_finding", e))?;

            for (uph_idx, ph) in u.proof_photos.iter().enumerate() {
                sqlx::query(
                    "INSERT INTO service_memo_proof_photos (id, memo_id, unit_finding_id, sort_order, label, photo_url, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)",
                )
                .bind(&ph.id)
                .bind(&m.id)
                .bind(&u.id)
                .bind(uph_idx as i64)
                .bind(&ph.label)
                .bind(&ph.photo_url)
                .bind(&ph.timestamp)
                .execute(&mut **tx)
                .await
                .map_err(|e| db_err("insert unit photo", e))?;
            }
        }
    }
    Ok(())
}

pub async fn sync_service_memos(pool: &SqlitePool, memos: &[ServiceMemo]) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin service_memos", e))?;
    write_service_memos_tx(&mut tx, memos).await?;
    tx.commit().await.map_err(|e| db_err("commit service_memos", e))
}

async fn read_service_memos(pool: &SqlitePool) -> Result<Vec<ServiceMemo>, String> {
    let mut assigned_map: HashMap<String, Vec<String>> = HashMap::new();
    for r in sqlx::query("SELECT memo_id, person_name FROM service_memo_assigned_personnel ORDER BY memo_id ASC, sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read memo personnel", e))?
    {
        let mid: String = r.try_get("memo_id").map_err(|e| db_err("mp.mid", e))?;
        let val: String = r.try_get("person_name").map_err(|e| db_err("mp.val", e))?;
        assigned_map.entry(mid).or_default().push(val);
    }

    let mut bgy_map: HashMap<String, Vec<String>> = HashMap::new();
    for r in sqlx::query("SELECT memo_id, barangay FROM service_memo_barangays ORDER BY memo_id ASC, sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read memo barangays", e))?
    {
        let mid: String = r.try_get("memo_id").map_err(|e| db_err("mb.mid", e))?;
        let val: String = r.try_get("barangay").map_err(|e| db_err("mb.val", e))?;
        bgy_map.entry(mid).or_default().push(val);
    }

    let mut req_map: HashMap<String, Vec<String>> = HashMap::new();
    for r in sqlx::query("SELECT memo_id, request_item FROM service_memo_requests ORDER BY memo_id ASC, sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read memo requests", e))?
    {
        let mid: String = r.try_get("memo_id").map_err(|e| db_err("mr.mid", e))?;
        let val: String = r.try_get("request_item").map_err(|e| db_err("mr.val", e))?;
        req_map.entry(mid).or_default().push(val);
    }

    let mut memo_photos_map: HashMap<String, Vec<ProofPhoto>> = HashMap::new();
    let mut unit_photos_map: HashMap<(String, String), Vec<ProofPhoto>> = HashMap::new();
    for r in sqlx::query("SELECT id, memo_id, unit_finding_id, label, photo_url, timestamp FROM service_memo_proof_photos ORDER BY sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read memo photos", e))?
    {
        let mid: String = r.try_get("memo_id").map_err(|e| db_err("ph.mid", e))?;
        let uid: Option<String> = r.try_get("unit_finding_id").map_err(|e| db_err("ph.uid", e))?;
        let photo = ProofPhoto {
            id: r.try_get("id").map_err(|e| db_err("ph.id", e))?,
            label: r.try_get("label").map_err(|e| db_err("ph.lbl", e))?,
            photo_url: r.try_get("photo_url").map_err(|e| db_err("ph.url", e))?,
            timestamp: r.try_get("timestamp").map_err(|e| db_err("ph.ts", e))?,
        };
        if let Some(u) = uid {
            unit_photos_map.entry((mid, u)).or_default().push(photo);
        } else {
            memo_photos_map.entry(mid).or_default().push(photo);
        }
    }

    let mut units_map: HashMap<String, Vec<UnitFinding>> = HashMap::new();
    for r in sqlx::query(
        "SELECT id, memo_id, finding_category, owner_name, item_inspected, item_other_specify, serial_number, location, remarks, recorded_by, recorded_at, inspection_date FROM service_memo_unit_findings ORDER BY memo_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read unit findings", e))?
    {
        let mid: String = r.try_get("memo_id").map_err(|e| db_err("uf.mid", e))?;
        let id: String = r.try_get("id").map_err(|e| db_err("uf.id", e))?;
        let photos = unit_photos_map.remove(&(mid.clone(), id.clone())).unwrap_or_default();
        units_map.entry(mid).or_default().push(UnitFinding {
            id,
            finding_category: r.try_get("finding_category").map_err(|e| db_err("uf.cat", e))?,
            owner_name: r.try_get("owner_name").map_err(|e| db_err("uf.own", e))?,
            item_inspected: r.try_get("item_inspected").map_err(|e| db_err("uf.item", e))?,
            item_other_specify: r.try_get("item_other_specify").map_err(|e| db_err("uf.other", e))?,
            serial_number: r.try_get("serial_number").map_err(|e| db_err("uf.sn", e))?,
            location: r.try_get("location").map_err(|e| db_err("uf.loc", e))?,
            proof_photos: photos,
            remarks: r.try_get("remarks").map_err(|e| db_err("uf.rem", e))?,
            recorded_by: r.try_get("recorded_by").map_err(|e| db_err("uf.rby", e))?,
            recorded_at: r.try_get("recorded_at").map_err(|e| db_err("uf.rat", e))?,
            inspection_date: r.try_get("inspection_date").map_err(|e| db_err("uf.idate", e))?,
        });
    }

    let rows = sqlx::query(
        "SELECT id, memo_number, memo_type, title, incident_description, project_batch, priority, units_for_inspection, date_created, date_attended, status, findings_operational, findings_tampered, findings_battery_replacement, findings_unit_replacement, findings_fire_damaged, findings_other, findings_notes, contractor_fee, contractor_receipt_no, is_paid FROM service_memos ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read service_memos", e))?;

    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        let id: String = r.try_get("id").map_err(|e| db_err("m.id", e))?;
        let paid_opt: Option<i64> = r.try_get("is_paid").map_err(|e| db_err("m.paid", e))?;
        out.push(ServiceMemo {
            id: id.clone(),
            memo_number: r.try_get("memo_number").map_err(|e| db_err("m.num", e))?,
            memo_type: r.try_get("memo_type").map_err(|e| db_err("m.type", e))?,
            title: r.try_get("title").map_err(|e| db_err("m.title", e))?,
            incident_description: r.try_get("incident_description").map_err(|e| db_err("m.desc", e))?,
            assigned_personnel: assigned_map.remove(&id).unwrap_or_default(),
            project_batch: r.try_get("project_batch").map_err(|e| db_err("m.batch", e))?,
            barangays: bgy_map.remove(&id).unwrap_or_default(),
            nature_of_request: req_map.remove(&id).unwrap_or_default(),
            priority: r.try_get("priority").map_err(|e| db_err("m.prio", e))?,
            units_for_inspection: r.try_get::<i64, _>("units_for_inspection").map_err(|e| db_err("m.units", e))?.max(0) as u32,
            date_created: r.try_get("date_created").map_err(|e| db_err("m.dc", e))?,
            date_attended: r.try_get("date_attended").map_err(|e| db_err("m.da", e))?,
            status: r.try_get("status").map_err(|e| db_err("m.st", e))?,
            findings_operational: r.try_get::<i64, _>("findings_operational").map_err(|e| db_err("m.fo", e))?.max(0) as u32,
            findings_tampered: r.try_get::<i64, _>("findings_tampered").map_err(|e| db_err("m.ft", e))?.max(0) as u32,
            findings_battery_replacement: r.try_get::<i64, _>("findings_battery_replacement").map_err(|e| db_err("m.fb", e))?.max(0) as u32,
            findings_unit_replacement: r.try_get::<i64, _>("findings_unit_replacement").map_err(|e| db_err("m.fu", e))?.max(0) as u32,
            findings_fire_damaged: r.try_get::<i64, _>("findings_fire_damaged").map_err(|e| db_err("m.ff", e))?.max(0) as u32,
            findings_other: r.try_get::<i64, _>("findings_other").map_err(|e| db_err("m.foth", e))?.max(0) as u32,
            findings_notes: r.try_get("findings_notes").map_err(|e| db_err("m.notes", e))?,
            contractor_fee: r.try_get("contractor_fee").map_err(|e| db_err("m.fee", e))?,
            contractor_receipt_no: r.try_get("contractor_receipt_no").map_err(|e| db_err("m.rcpt", e))?,
            is_paid: paid_opt.map(|v| v != 0),
            proof_photos: memo_photos_map.remove(&id).unwrap_or_default(),
            unit_findings: units_map.remove(&id).unwrap_or_default(),
        });
    }
    Ok(out)
}

async fn write_unit_movements_tx(
    tx: &mut Transaction<'_, Sqlite>,
    items: &[UnitMovement],
) -> Result<(), String> {
    sqlx::query("DELETE FROM unit_movements")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear unit_movements", e))?;
    for (idx, m) in items.iter().enumerate() {
        sqlx::query(
            "INSERT INTO unit_movements (id, sort_order, movement_number, date, project_batch, barangay, account_name, account_no, unit_serial_no, pv_serial_no, activity_type, previous_location, new_location, personnel, status, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&m.id)
        .bind(idx as i64)
        .bind(&m.movement_number)
        .bind(&m.date)
        .bind(&m.project_batch)
        .bind(&m.barangay)
        .bind(&m.account_name)
        .bind(&m.account_no)
        .bind(&m.unit_serial_no)
        .bind(&m.pv_serial_no)
        .bind(&m.activity_type)
        .bind(&m.previous_location)
        .bind(&m.new_location)
        .bind(&m.personnel)
        .bind(&m.status)
        .bind(&m.remarks)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert unit_movement", e))?;
    }
    Ok(())
}

pub async fn sync_unit_movements(pool: &SqlitePool, items: &[UnitMovement]) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin unit_movements", e))?;
    write_unit_movements_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit unit_movements", e))
}

async fn read_unit_movements(pool: &SqlitePool) -> Result<Vec<UnitMovement>, String> {
    let rows = sqlx::query(
        "SELECT id, movement_number, date, project_batch, barangay, account_name, account_no, unit_serial_no, pv_serial_no, activity_type, previous_location, new_location, personnel, status, remarks FROM unit_movements ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read unit_movements", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(UnitMovement {
            id: r.try_get("id").map_err(|e| db_err("um.id", e))?,
            movement_number: r.try_get("movement_number").map_err(|e| db_err("um.num", e))?,
            date: r.try_get("date").map_err(|e| db_err("um.date", e))?,
            project_batch: r.try_get("project_batch").map_err(|e| db_err("um.batch", e))?,
            barangay: r.try_get("barangay").map_err(|e| db_err("um.bgy", e))?,
            account_name: r.try_get("account_name").map_err(|e| db_err("um.aname", e))?,
            account_no: r.try_get("account_no").map_err(|e| db_err("um.ano", e))?,
            unit_serial_no: r.try_get("unit_serial_no").map_err(|e| db_err("um.usn", e))?,
            pv_serial_no: r.try_get("pv_serial_no").map_err(|e| db_err("um.pv", e))?,
            activity_type: r.try_get("activity_type").map_err(|e| db_err("um.act", e))?,
            previous_location: r.try_get("previous_location").map_err(|e| db_err("um.ploc", e))?,
            new_location: r.try_get("new_location").map_err(|e| db_err("um.nloc", e))?,
            personnel: r.try_get("personnel").map_err(|e| db_err("um.per", e))?,
            status: r.try_get("status").map_err(|e| db_err("um.st", e))?,
            remarks: r.try_get("remarks").map_err(|e| db_err("um.rem", e))?,
        });
    }
    Ok(out)
}

async fn write_barangay_visits_tx(
    tx: &mut Transaction<'_, Sqlite>,
    items: &[BarangayVisit],
) -> Result<(), String> {
    sqlx::query("DELETE FROM barangay_visits")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear barangay_visits", e))?;
    for (idx, v) in items.iter().enumerate() {
        sqlx::query(
            "INSERT INTO barangay_visits (id, sort_order, barangay, municipality, visit_date, remarks, encoded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&v.id)
        .bind(idx as i64)
        .bind(&v.barangay)
        .bind(&v.municipality)
        .bind(&v.visit_date)
        .bind(&v.remarks)
        .bind(&v.encoded_by)
        .bind(&v.created_at)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert barangay_visit", e))?;
    }
    Ok(())
}

pub async fn sync_barangay_visits(pool: &SqlitePool, items: &[BarangayVisit]) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin barangay_visits", e))?;
    write_barangay_visits_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit barangay_visits", e))
}

async fn read_barangay_visits(pool: &SqlitePool) -> Result<Vec<BarangayVisit>, String> {
    let rows = sqlx::query(
        "SELECT id, barangay, municipality, visit_date, remarks, encoded_by, created_at FROM barangay_visits ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read barangay_visits", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(BarangayVisit {
            id: r.try_get("id").map_err(|e| db_err("bv.id", e))?,
            barangay: r.try_get("barangay").map_err(|e| db_err("bv.bgy", e))?,
            municipality: r.try_get("municipality").map_err(|e| db_err("bv.muni", e))?,
            visit_date: r.try_get("visit_date").map_err(|e| db_err("bv.vd", e))?,
            remarks: r.try_get("remarks").map_err(|e| db_err("bv.rem", e))?,
            encoded_by: r.try_get("encoded_by").map_err(|e| db_err("bv.enc", e))?,
            created_at: r.try_get("created_at").map_err(|e| db_err("bv.ca", e))?,
        });
    }
    Ok(out)
}

// ==========================================
// Field Travel Schedules, Allowances & Rates
// ==========================================

async fn write_field_travel_tx(
    tx: &mut Transaction<'_, Sqlite>,
    snap: &FieldTravelStoreSnapshot,
) -> Result<(), String> {
    set_sequence_counters_tx(tx, "travel", &snap.travel_sequence_counters).await?;
    set_sequence_counters_tx(tx, "ta", &snap.ta_sequence_counters).await?;

    if let Some(ref cfg) = snap.allowance_rate_config {
        sqlx::query(
            "INSERT OR REPLACE INTO allowance_rate_config (id, base_daily_rate, overnight_multiplier, via_gensan_multiplier, updated_at, updated_by) VALUES (1, ?, ?, ?, ?, ?)",
        )
        .bind(cfg.base_daily_rate)
        .bind(cfg.overnight_multiplier)
        .bind(cfg.via_gensan_multiplier)
        .bind(&cfg.updated_at)
        .bind(&cfg.updated_by)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("upsert allowance_rate_config", e))?;

        sqlx::query("DELETE FROM allowance_location_multipliers")
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("clear allowance_location_multipliers", e))?;
        for (idx, loc) in cfg.location_multipliers.iter().enumerate() {
            sqlx::query(
                "INSERT INTO allowance_location_multipliers (id, sort_order, location_name, multiplier, notes) VALUES (?, ?, ?, ?, ?)",
            )
            .bind(&loc.id)
            .bind(idx as i64)
            .bind(&loc.location_name)
            .bind(loc.multiplier)
            .bind(&loc.notes)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert allowance_location_multiplier", e))?;
        }
    }

    sqlx::query("DELETE FROM travel_schedules")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear travel_schedules", e))?;
    for (idx, s) in snap.travel_schedules.iter().enumerate() {
        sqlx::query(
            "INSERT INTO travel_schedules (id, sort_order, travel_id, coordinator_id, coordinator_username, coordinator_name, start_date, end_date, default_project_batch, transportation, general_purpose, general_remarks, status, linked_allowance_request_id, cancellation_reason, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&s.id)
        .bind(idx as i64)
        .bind(&s.travel_id)
        .bind(&s.coordinator_id)
        .bind(&s.coordinator_username)
        .bind(&s.coordinator_name)
        .bind(&s.start_date)
        .bind(&s.end_date)
        .bind(&s.default_project_batch)
        .bind(&s.transportation)
        .bind(&s.general_purpose)
        .bind(&s.general_remarks)
        .bind(&s.status)
        .bind(&s.linked_allowance_request_id)
        .bind(&s.cancellation_reason)
        .bind(&s.created_at)
        .bind(&s.updated_at)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert travel_schedule", e))?;

        for (i_idx, item) in s.itinerary_items.iter().enumerate() {
            sqlx::query(
                "INSERT INTO travel_itinerary_items (itinerary_id, schedule_id, sort_order, travel_id, visit_date, start_time, end_time, project_batch, barangay, planned_activities, is_overnight, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&item.itinerary_id)
            .bind(&s.id)
            .bind(i_idx as i64)
            .bind(&item.travel_id)
            .bind(&item.visit_date)
            .bind(&item.start_time)
            .bind(&item.end_time)
            .bind(&item.project_batch)
            .bind(&item.barangay)
            .bind(&item.planned_activities)
            .bind(if item.is_overnight { 1i64 } else { 0i64 })
            .bind(&item.remarks)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert travel_itinerary_item", e))?;
        }

        for (a_idx, log) in s.amendment_logs.iter().enumerate() {
            sqlx::query(
                "INSERT INTO travel_amendment_logs (id, schedule_id, sort_order, amended_at, amended_by, reason) VALUES (?, ?, ?, ?, ?, ?)",
            )
            .bind(&log.id)
            .bind(&s.id)
            .bind(a_idx as i64)
            .bind(&log.amended_at)
            .bind(&log.amended_by)
            .bind(&log.reason)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert travel_amendment_log", e))?;

            for (c_idx, ch) in log.changes.iter().enumerate() {
                sqlx::query(
                    "INSERT INTO travel_amendment_changes (schedule_id, amendment_id, sort_order, change_text) VALUES (?, ?, ?, ?)",
                )
                .bind(&s.id)
                .bind(&log.id)
                .bind(c_idx as i64)
                .bind(ch)
                .execute(&mut **tx)
                .await
                .map_err(|e| db_err("insert travel_amendment_change", e))?;
            }
        }
    }

    sqlx::query("DELETE FROM travel_allowance_requests")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear travel_allowance_requests", e))?;
    for (idx, r) in snap.travel_requests.iter().enumerate() {
        let sched_snap_json = r
            .schedule_snapshot
            .as_ref()
            .map(|s| json_string(s, "schedule_snapshot"))
            .transpose()?;
        sqlx::query(
            "INSERT INTO travel_allowance_requests (id, sort_order, ta_id, travel_id, coordinator_id, coordinator_username, coordinator_name, personnel, destination, departure_date, return_date, purpose, project_batch, transportation, remarks, via_gensan, route_details, other_travel_details, schedule_snapshot_json, daily_allowance_total, has_incidental, incidental_purpose, incidental_requested_amount, incidental_remarks, grand_total, amount, status, version, created_by_id, created_by_username, created_by_name, created_at, updated_at, submitted_at, approved_at, approved_by, reviewed_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&r.id)
        .bind(idx as i64)
        .bind(&r.ta_id)
        .bind(&r.travel_id)
        .bind(&r.coordinator_id)
        .bind(&r.coordinator_username)
        .bind(&r.coordinator_name)
        .bind(&r.personnel)
        .bind(&r.destination)
        .bind(&r.departure_date)
        .bind(&r.return_date)
        .bind(&r.purpose)
        .bind(&r.project_batch)
        .bind(&r.transportation)
        .bind(&r.remarks)
        .bind(if r.via_gensan { 1i64 } else { 0i64 })
        .bind(&r.route_details)
        .bind(&r.other_travel_details)
        .bind(&sched_snap_json)
        .bind(r.daily_allowance_total)
        .bind(if r.incidental_fund.has_incidental { 1i64 } else { 0i64 })
        .bind(&r.incidental_fund.purpose)
        .bind(r.incidental_fund.requested_amount)
        .bind(&r.incidental_fund.remarks)
        .bind(r.grand_total)
        .bind(r.amount)
        .bind(&r.status)
        .bind(r.version as i64)
        .bind(&r.created_by_id)
        .bind(&r.created_by_username)
        .bind(&r.created_by_name)
        .bind(&r.created_at)
        .bind(&r.updated_at)
        .bind(&r.submitted_at)
        .bind(&r.approved_at)
        .bind(&r.approved_by)
        .bind(&r.reviewed_by)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert travel_allowance_request", e))?;

        for (d_idx, d) in r.daily_allowances.iter().enumerate() {
            let bgys = json_string(&d.barangays, "daily_allowance.barangays")?;
            sqlx::query(
                "INSERT INTO travel_allowance_daily_items (id, request_id, sort_order, ta_id, visit_date, barangays_json, time_window, is_overnight, location_multiplier, policy_computed_amount, requested_amount, remarks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&d.id)
            .bind(&r.id)
            .bind(d_idx as i64)
            .bind(&d.ta_id)
            .bind(&d.visit_date)
            .bind(&bgys)
            .bind(&d.time_window)
            .bind(if d.is_overnight { 1i64 } else { 0i64 })
            .bind(d.location_multiplier)
            .bind(d.policy_computed_amount)
            .bind(d.requested_amount)
            .bind(&d.remarks)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert daily_allowance", e))?;
        }

        for (l_idx, log) in r.approval_logs.iter().enumerate() {
            sqlx::query(
                "INSERT INTO travel_allowance_approval_logs (id, request_id, sort_order, ta_id, version, action, from_status, to_status, actor_username, actor_name, remarks, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&log.id)
            .bind(&r.id)
            .bind(l_idx as i64)
            .bind(&log.ta_id)
            .bind(log.version as i64)
            .bind(&log.action)
            .bind(&log.from_status)
            .bind(&log.to_status)
            .bind(&log.actor_username)
            .bind(&log.actor_name)
            .bind(&log.remarks)
            .bind(&log.timestamp)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert approval_log", e))?;
        }
    }
    Ok(())
}

pub async fn sync_field_travel(
    pool: &SqlitePool,
    snap: &FieldTravelStoreSnapshot,
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin field_travel", e))?;
    write_field_travel_tx(&mut tx, snap).await?;
    tx.commit().await.map_err(|e| db_err("commit field_travel", e))
}

async fn read_field_travel(
    pool: &SqlitePool,
) -> Result<
    (
        Vec<FieldTravelSchedule>,
        HashMap<u32, u32>,
        Vec<TravelAllowanceRequest>,
        HashMap<u32, u32>,
        Option<AllowanceRateConfig>,
    ),
    String,
> {
    let travel_counters = load_sequence_counters(pool, "travel").await?;
    let ta_counters = load_sequence_counters(pool, "ta").await?;

    let mut loc_mults = Vec::new();
    for r in sqlx::query("SELECT id, location_name, multiplier, notes FROM allowance_location_multipliers ORDER BY sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read allowance_location_multipliers", e))?
    {
        loc_mults.push(LocationRateMultiplier {
            id: r.try_get("id").map_err(|e| db_err("loc.id", e))?,
            location_name: r.try_get("location_name").map_err(|e| db_err("loc.name", e))?,
            multiplier: r.try_get("multiplier").map_err(|e| db_err("loc.mult", e))?,
            notes: r.try_get("notes").map_err(|e| db_err("loc.notes", e))?,
        });
    }

    let rate_cfg = if let Some(r) = sqlx::query(
        "SELECT base_daily_rate, overnight_multiplier, via_gensan_multiplier, updated_at, updated_by FROM allowance_rate_config WHERE id = 1",
    )
    .fetch_optional(pool)
    .await
    .map_err(|e| db_err("read allowance_rate_config", e))?
    {
        let base: f64 = r.try_get("base_daily_rate").map_err(|e| db_err("rc.base", e))?;
        if base > 0.0 && base.is_finite() {
            Some(AllowanceRateConfig {
                base_daily_rate: base,
                overnight_multiplier: r.try_get("overnight_multiplier").map_err(|e| db_err("rc.ov", e))?,
                via_gensan_multiplier: r.try_get("via_gensan_multiplier").map_err(|e| db_err("rc.vg", e))?,
                location_multipliers: loc_mults,
                updated_at: r.try_get("updated_at").map_err(|e| db_err("rc.uat", e))?,
                updated_by: r.try_get("updated_by").map_err(|e| db_err("rc.uby", e))?,
            })
        } else {
            None
        }
    } else {
        None
    };

    let mut itin_map: HashMap<String, Vec<FieldVisitItineraryItem>> = HashMap::new();
    for r in sqlx::query(
        "SELECT itinerary_id, schedule_id, travel_id, visit_date, start_time, end_time, project_batch, barangay, planned_activities, is_overnight, remarks FROM travel_itinerary_items ORDER BY schedule_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read itinerary_items", e))?
    {
        let sid: String = r.try_get("schedule_id").map_err(|e| db_err("it.sid", e))?;
        itin_map.entry(sid).or_default().push(FieldVisitItineraryItem {
            itinerary_id: r.try_get("itinerary_id").map_err(|e| db_err("it.id", e))?,
            travel_id: r.try_get("travel_id").map_err(|e| db_err("it.tid", e))?,
            visit_date: r.try_get("visit_date").map_err(|e| db_err("it.vd", e))?,
            start_time: r.try_get("start_time").map_err(|e| db_err("it.st", e))?,
            end_time: r.try_get("end_time").map_err(|e| db_err("it.et", e))?,
            project_batch: r.try_get("project_batch").map_err(|e| db_err("it.pb", e))?,
            barangay: r.try_get("barangay").map_err(|e| db_err("it.bgy", e))?,
            planned_activities: r.try_get("planned_activities").map_err(|e| db_err("it.pa", e))?,
            is_overnight: r.try_get::<i64, _>("is_overnight").map_err(|e| db_err("it.ov", e))? != 0,
            remarks: r.try_get("remarks").map_err(|e| db_err("it.rem", e))?,
        });
    }

    let mut ch_map: HashMap<(String, String), Vec<String>> = HashMap::new();
    for r in sqlx::query(
        "SELECT schedule_id, amendment_id, change_text FROM travel_amendment_changes ORDER BY schedule_id ASC, amendment_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read amendment_changes", e))?
    {
        let sid: String = r.try_get("schedule_id").map_err(|e| db_err("ac.sid", e))?;
        let aid: String = r.try_get("amendment_id").map_err(|e| db_err("ac.aid", e))?;
        let txt: String = r.try_get("change_text").map_err(|e| db_err("ac.txt", e))?;
        ch_map.entry((sid, aid)).or_default().push(txt);
    }

    let mut amend_map: HashMap<String, Vec<TravelAmendmentLog>> = HashMap::new();
    for r in sqlx::query(
        "SELECT id, schedule_id, amended_at, amended_by, reason FROM travel_amendment_logs ORDER BY schedule_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read amendment_logs", e))?
    {
        let sid: String = r.try_get("schedule_id").map_err(|e| db_err("al.sid", e))?;
        let id: String = r.try_get("id").map_err(|e| db_err("al.id", e))?;
        let changes = ch_map.remove(&(sid.clone(), id.clone())).unwrap_or_default();
        amend_map.entry(sid).or_default().push(TravelAmendmentLog {
            id,
            amended_at: r.try_get("amended_at").map_err(|e| db_err("al.at", e))?,
            amended_by: r.try_get("amended_by").map_err(|e| db_err("al.by", e))?,
            reason: r.try_get("reason").map_err(|e| db_err("al.rs", e))?,
            changes,
        });
    }

    let mut schedules = Vec::new();
    for r in sqlx::query(
        "SELECT id, travel_id, coordinator_id, coordinator_username, coordinator_name, start_date, end_date, default_project_batch, transportation, general_purpose, general_remarks, status, linked_allowance_request_id, cancellation_reason, created_at, updated_at FROM travel_schedules ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read travel_schedules", e))?
    {
        let id: String = r.try_get("id").map_err(|e| db_err("ts.id", e))?;
        schedules.push(FieldTravelSchedule {
            id: id.clone(),
            travel_id: r.try_get("travel_id").map_err(|e| db_err("ts.tid", e))?,
            coordinator_id: r.try_get("coordinator_id").map_err(|e| db_err("ts.cid", e))?,
            coordinator_username: r.try_get("coordinator_username").map_err(|e| db_err("ts.cu", e))?,
            coordinator_name: r.try_get("coordinator_name").map_err(|e| db_err("ts.cn", e))?,
            start_date: r.try_get("start_date").map_err(|e| db_err("ts.sd", e))?,
            end_date: r.try_get("end_date").map_err(|e| db_err("ts.ed", e))?,
            default_project_batch: r.try_get("default_project_batch").map_err(|e| db_err("ts.dpb", e))?,
            transportation: r.try_get("transportation").map_err(|e| db_err("ts.tr", e))?,
            general_purpose: r.try_get("general_purpose").map_err(|e| db_err("ts.gp", e))?,
            general_remarks: r.try_get("general_remarks").map_err(|e| db_err("ts.gr", e))?,
            status: r.try_get("status").map_err(|e| db_err("ts.st", e))?,
            linked_allowance_request_id: r.try_get("linked_allowance_request_id").map_err(|e| db_err("ts.lk", e))?,
            itinerary_items: itin_map.remove(&id).unwrap_or_default(),
            amendment_logs: amend_map.remove(&id).unwrap_or_default(),
            cancellation_reason: r.try_get("cancellation_reason").map_err(|e| db_err("ts.cr", e))?,
            created_at: r.try_get("created_at").map_err(|e| db_err("ts.ca", e))?,
            updated_at: r.try_get("updated_at").map_err(|e| db_err("ts.ua", e))?,
        });
    }

    let mut daily_map: HashMap<String, Vec<DailyAllowanceDetail>> = HashMap::new();
    for r in sqlx::query(
        "SELECT id, request_id, ta_id, visit_date, barangays_json, time_window, is_overnight, location_multiplier, policy_computed_amount, requested_amount, remarks FROM travel_allowance_daily_items ORDER BY request_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read daily_items", e))?
    {
        let rid: String = r.try_get("request_id").map_err(|e| db_err("da.rid", e))?;
        let bgys_raw: String = r.try_get("barangays_json").map_err(|e| db_err("da.bgy", e))?;
        daily_map.entry(rid).or_default().push(DailyAllowanceDetail {
            id: r.try_get("id").map_err(|e| db_err("da.id", e))?,
            ta_id: r.try_get("ta_id").map_err(|e| db_err("da.tid", e))?,
            visit_date: r.try_get("visit_date").map_err(|e| db_err("da.vd", e))?,
            barangays: parse_json(&bgys_raw, "daily_allowance.barangays")?,
            time_window: r.try_get("time_window").map_err(|e| db_err("da.tw", e))?,
            is_overnight: r.try_get::<i64, _>("is_overnight").map_err(|e| db_err("da.ov", e))? != 0,
            location_multiplier: r.try_get("location_multiplier").map_err(|e| db_err("da.lm", e))?,
            policy_computed_amount: r.try_get("policy_computed_amount").map_err(|e| db_err("da.pa", e))?,
            requested_amount: r.try_get("requested_amount").map_err(|e| db_err("da.ra", e))?,
            remarks: r.try_get("remarks").map_err(|e| db_err("da.rem", e))?,
        });
    }

    let mut alog_map: HashMap<String, Vec<TravelApprovalLogEntry>> = HashMap::new();
    for r in sqlx::query(
        "SELECT id, request_id, ta_id, version, action, from_status, to_status, actor_username, actor_name, remarks, timestamp FROM travel_allowance_approval_logs ORDER BY request_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read approval_logs", e))?
    {
        let rid: String = r.try_get("request_id").map_err(|e| db_err("ap.rid", e))?;
        alog_map.entry(rid).or_default().push(TravelApprovalLogEntry {
            id: r.try_get("id").map_err(|e| db_err("ap.id", e))?,
            ta_id: r.try_get("ta_id").map_err(|e| db_err("ap.tid", e))?,
            version: r.try_get::<i64, _>("version").map_err(|e| db_err("ap.ver", e))?.max(0) as u32,
            action: r.try_get("action").map_err(|e| db_err("ap.act", e))?,
            from_status: r.try_get("from_status").map_err(|e| db_err("ap.fs", e))?,
            to_status: r.try_get("to_status").map_err(|e| db_err("ap.ts", e))?,
            actor_username: r.try_get("actor_username").map_err(|e| db_err("ap.au", e))?,
            actor_name: r.try_get("actor_name").map_err(|e| db_err("ap.an", e))?,
            remarks: r.try_get("remarks").map_err(|e| db_err("ap.rem", e))?,
            timestamp: r.try_get("timestamp").map_err(|e| db_err("ap.tsp", e))?,
        });
    }

    let mut requests = Vec::new();
    for r in sqlx::query(
        "SELECT id, ta_id, travel_id, coordinator_id, coordinator_username, coordinator_name, personnel, destination, departure_date, return_date, purpose, project_batch, transportation, remarks, via_gensan, route_details, other_travel_details, schedule_snapshot_json, daily_allowance_total, has_incidental, incidental_purpose, incidental_requested_amount, incidental_remarks, grand_total, amount, status, version, created_by_id, created_by_username, created_by_name, created_at, updated_at, submitted_at, approved_at, approved_by, reviewed_by FROM travel_allowance_requests ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read travel_allowance_requests", e))?
    {
        let id: String = r.try_get("id").map_err(|e| db_err("ta.id", e))?;
        let snap_raw: Option<String> = r.try_get("schedule_snapshot_json").map_err(|e| db_err("ta.ss", e))?;
        let schedule_snapshot = snap_raw
            .as_deref()
            .map(|raw| parse_json::<FieldTravelSchedule>(raw, "schedule_snapshot"))
            .transpose()?;
        requests.push(TravelAllowanceRequest {
            id: id.clone(),
            ta_id: r.try_get("ta_id").map_err(|e| db_err("ta.tid", e))?,
            travel_id: r.try_get("travel_id").map_err(|e| db_err("ta.trid", e))?,
            coordinator_id: r.try_get("coordinator_id").map_err(|e| db_err("ta.cid", e))?,
            coordinator_username: r.try_get("coordinator_username").map_err(|e| db_err("ta.cu", e))?,
            coordinator_name: r.try_get("coordinator_name").map_err(|e| db_err("ta.cn", e))?,
            personnel: r.try_get("personnel").map_err(|e| db_err("ta.per", e))?,
            destination: r.try_get("destination").map_err(|e| db_err("ta.dst", e))?,
            departure_date: r.try_get("departure_date").map_err(|e| db_err("ta.dd", e))?,
            return_date: r.try_get("return_date").map_err(|e| db_err("ta.rd", e))?,
            purpose: r.try_get("purpose").map_err(|e| db_err("ta.pur", e))?,
            project_batch: r.try_get("project_batch").map_err(|e| db_err("ta.pb", e))?,
            transportation: r.try_get("transportation").map_err(|e| db_err("ta.tr", e))?,
            remarks: r.try_get("remarks").map_err(|e| db_err("ta.rem", e))?,
            via_gensan: r.try_get::<i64, _>("via_gensan").map_err(|e| db_err("ta.vg", e))? != 0,
            route_details: r.try_get("route_details").map_err(|e| db_err("ta.rdet", e))?,
            other_travel_details: r.try_get("other_travel_details").map_err(|e| db_err("ta.otd", e))?,
            schedule_snapshot,
            daily_allowances: daily_map.remove(&id).unwrap_or_default(),
            daily_allowance_total: r.try_get("daily_allowance_total").map_err(|e| db_err("ta.dat", e))?,
            incidental_fund: IncidentalFundRequest {
                has_incidental: r.try_get::<i64, _>("has_incidental").map_err(|e| db_err("ta.hi", e))? != 0,
                purpose: r.try_get("incidental_purpose").map_err(|e| db_err("ta.ip", e))?,
                requested_amount: r.try_get("incidental_requested_amount").map_err(|e| db_err("ta.ira", e))?,
                remarks: r.try_get("incidental_remarks").map_err(|e| db_err("ta.ir", e))?,
            },
            grand_total: r.try_get("grand_total").map_err(|e| db_err("ta.gt", e))?,
            amount: r.try_get("amount").map_err(|e| db_err("ta.amt", e))?,
            status: r.try_get("status").map_err(|e| db_err("ta.st", e))?,
            version: r.try_get::<i64, _>("version").map_err(|e| db_err("ta.ver", e))?.max(0) as u32,
            approval_logs: alog_map.remove(&id).unwrap_or_default(),
            created_by_id: r.try_get("created_by_id").map_err(|e| db_err("ta.cbi", e))?,
            created_by_username: r.try_get("created_by_username").map_err(|e| db_err("ta.cbu", e))?,
            created_by_name: r.try_get("created_by_name").map_err(|e| db_err("ta.cbn", e))?,
            created_at: r.try_get("created_at").map_err(|e| db_err("ta.ca", e))?,
            updated_at: r.try_get("updated_at").map_err(|e| db_err("ta.ua", e))?,
            submitted_at: r.try_get("submitted_at").map_err(|e| db_err("ta.sa", e))?,
            approved_at: r.try_get("approved_at").map_err(|e| db_err("ta.aa", e))?,
            approved_by: r.try_get("approved_by").map_err(|e| db_err("ta.ab", e))?,
            reviewed_by: r.try_get("reviewed_by").map_err(|e| db_err("ta.rb", e))?,
        });
    }

    Ok((schedules, travel_counters, requests, ta_counters, rate_cfg))
}

// ==========================================
// Account Status Snapshots (Row-level & Period-level)
// ==========================================

async fn write_single_account_status_snapshot_tx(
    tx: &mut Transaction<'_, Sqlite>,
    snap: &AccountStatusSnapshot,
) -> Result<(), String> {
    sqlx::query("DELETE FROM account_status_snapshots WHERE period = ?")
        .bind(&snap.period)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("delete account_status_snapshot", e))?;

    sqlx::query(
        "INSERT INTO account_status_snapshots (period, file_name, uploaded_at, uploaded_by) VALUES (?, ?, ?, ?)",
    )
    .bind(&snap.period)
    .bind(&snap.file_name)
    .bind(&snap.uploaded_at)
    .bind(&snap.uploaded_by)
    .execute(&mut **tx)
    .await
    .map_err(|e| db_err("insert account_status_snapshot", e))?;

    for (idx, rec) in snap.records.iter().enumerate() {
        sqlx::query(
            "INSERT INTO account_status_records (period, sort_order, user_code, user_name, address, account_status, last_payment_date, expiration_date, total_load_days, payment_count, days_since_last_payment, is_manual_override, tag_remarks, tagged_by, tagged_at, sheet_status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&snap.period)
        .bind(idx as i64)
        .bind(&rec.user_code)
        .bind(&rec.user_name)
        .bind(&rec.address)
        .bind(&rec.account_status)
        .bind(&rec.last_payment_date)
        .bind(&rec.expiration_date)
        .bind(rec.total_load_days)
        .bind(rec.payment_count)
        .bind(rec.days_since_last_payment)
        .bind(if rec.is_manual_override { 1i64 } else { 0i64 })
        .bind(&rec.tag_remarks)
        .bind(&rec.tagged_by)
        .bind(&rec.tagged_at)
        .bind(&rec.sheet_status)
        .bind(&rec.updated_at)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert account_status_record", e))?;
    }
    Ok(())
}

async fn write_all_account_status_tx(
    tx: &mut Transaction<'_, Sqlite>,
    snapshots: &HashMap<String, AccountStatusSnapshot>,
) -> Result<(), String> {
    sqlx::query("DELETE FROM account_status_snapshots")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear account_status_snapshots", e))?;
    for snap in snapshots.values() {
        write_single_account_status_snapshot_tx(tx, snap).await?;
    }
    Ok(())
}

pub async fn upsert_account_status_snapshot(
    pool: &SqlitePool,
    snap: &AccountStatusSnapshot,
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin upsert account_status", e))?;
    write_single_account_status_snapshot_tx(&mut tx, snap).await?;
    tx.commit().await.map_err(|e| db_err("commit upsert account_status", e))
}

pub async fn update_single_account_status_record(
    pool: &SqlitePool,
    period: &str,
    rec: &AccountStatusRecord,
) -> Result<(), String> {
    let res = sqlx::query(
        "UPDATE account_status_records SET account_status = ?, is_manual_override = ?, tag_remarks = ?, tagged_by = ?, tagged_at = ?, updated_at = ? WHERE period = ? AND UPPER(user_code) = UPPER(?)",
    )
    .bind(&rec.account_status)
    .bind(if rec.is_manual_override { 1i64 } else { 0i64 })
    .bind(&rec.tag_remarks)
    .bind(&rec.tagged_by)
    .bind(&rec.tagged_at)
    .bind(&rec.updated_at)
    .bind(period)
    .bind(&rec.user_code)
    .execute(pool)
    .await
    .map_err(|e| db_err("update account_status_record", e))?;

    if res.rows_affected() == 0 {
        return Err(format!(
            "[db] Account '{}' in period '{}' not found in SQLite",
            rec.user_code, period
        ));
    }
    Ok(())
}

pub async fn delete_account_status_period(pool: &SqlitePool, period: &str) -> Result<(), String> {
    sqlx::query("DELETE FROM account_status_snapshots WHERE period = ?")
        .bind(period)
        .execute(pool)
        .await
        .map_err(|e| db_err("delete account_status_period", e))?;
    Ok(())
}

async fn read_all_account_status(
    pool: &SqlitePool,
) -> Result<HashMap<String, AccountStatusSnapshot>, String> {
    let mut records_by_period: HashMap<String, Vec<AccountStatusRecord>> = HashMap::new();
    for r in sqlx::query(
        "SELECT period, user_code, user_name, address, account_status, last_payment_date, expiration_date, total_load_days, payment_count, days_since_last_payment, is_manual_override, tag_remarks, tagged_by, tagged_at, sheet_status, updated_at FROM account_status_records ORDER BY period ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read account_status_records", e))?
    {
        let period: String = r.try_get("period").map_err(|e| db_err("asr.per", e))?;
        records_by_period
            .entry(period)
            .or_default()
            .push(AccountStatusRecord {
                user_code: r.try_get("user_code").map_err(|e| db_err("asr.uc", e))?,
                user_name: r.try_get("user_name").map_err(|e| db_err("asr.un", e))?,
                address: r.try_get("address").map_err(|e| db_err("asr.addr", e))?,
                account_status: r.try_get("account_status").map_err(|e| db_err("asr.st", e))?,
                last_payment_date: r.try_get("last_payment_date").map_err(|e| db_err("asr.lpd", e))?,
                expiration_date: r.try_get("expiration_date").map_err(|e| db_err("asr.exp", e))?,
                total_load_days: r.try_get("total_load_days").map_err(|e| db_err("asr.tld", e))?,
                payment_count: r.try_get("payment_count").map_err(|e| db_err("asr.pc", e))?,
                days_since_last_payment: r.try_get("days_since_last_payment").map_err(|e| db_err("asr.dslp", e))?,
                is_manual_override: r.try_get::<i64, _>("is_manual_override").map_err(|e| db_err("asr.mo", e))? != 0,
                tag_remarks: r.try_get("tag_remarks").map_err(|e| db_err("asr.tr", e))?,
                tagged_by: r.try_get("tagged_by").map_err(|e| db_err("asr.tb", e))?,
                tagged_at: r.try_get("tagged_at").map_err(|e| db_err("asr.ta", e))?,
                sheet_status: r.try_get("sheet_status").map_err(|e| db_err("asr.ss", e))?,
                updated_at: r.try_get("updated_at").map_err(|e| db_err("asr.ua", e))?,
            });
    }

    let mut out = HashMap::new();
    for r in sqlx::query("SELECT period, file_name, uploaded_at, uploaded_by FROM account_status_snapshots")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read account_status_snapshots", e))?
    {
        let period: String = r.try_get("period").map_err(|e| db_err("ass.per", e))?;
        let records = records_by_period.remove(&period).unwrap_or_default();
        out.insert(
            period.clone(),
            AccountStatusSnapshot {
                period,
                file_name: r.try_get("file_name").map_err(|e| db_err("ass.fn", e))?,
                uploaded_at: r.try_get("uploaded_at").map_err(|e| db_err("ass.uat", e))?,
                uploaded_by: r.try_get("uploaded_by").map_err(|e| db_err("ass.uby", e))?,
                records,
            },
        );
    }
    Ok(out)
}

// ==========================================
// Load Collections & Monthly Reports
// ==========================================

async fn write_load_collections_tx(
    tx: &mut Transaction<'_, Sqlite>,
    items: &[LoadCollectionRecord],
) -> Result<(), String> {
    sqlx::query("DELETE FROM load_collections")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear load_collections", e))?;
    for (idx, c) in items.iter().enumerate() {
        sqlx::query(
            "INSERT INTO load_collections (id, sort_order, ref_no, project_batch, barangay, agent_code, date_paid, si_number, amount, particulars, remarks, load_reference, encoded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&c.id)
        .bind(idx as i64)
        .bind(&c.ref_no)
        .bind(&c.project_batch)
        .bind(&c.barangay)
        .bind(&c.agent_code)
        .bind(&c.date_paid)
        .bind(&c.si_number)
        .bind(c.amount)
        .bind(&c.particulars)
        .bind(&c.remarks)
        .bind(&c.load_reference)
        .bind(&c.encoded_by)
        .bind(&c.created_at)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert load_collection", e))?;
    }
    Ok(())
}

pub async fn sync_load_collections(
    pool: &SqlitePool,
    items: &[LoadCollectionRecord],
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin load_collections", e))?;
    write_load_collections_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit load_collections", e))
}

async fn read_load_collections(pool: &SqlitePool) -> Result<Vec<LoadCollectionRecord>, String> {
    let rows = sqlx::query(
        "SELECT id, ref_no, project_batch, barangay, agent_code, date_paid, si_number, amount, particulars, remarks, load_reference, encoded_by, created_at FROM load_collections ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read load_collections", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(LoadCollectionRecord {
            id: r.try_get("id").map_err(|e| db_err("lc.id", e))?,
            ref_no: r.try_get("ref_no").map_err(|e| db_err("lc.ref", e))?,
            project_batch: r.try_get("project_batch").map_err(|e| db_err("lc.pb", e))?,
            barangay: r.try_get("barangay").map_err(|e| db_err("lc.bgy", e))?,
            agent_code: r.try_get("agent_code").map_err(|e| db_err("lc.ag", e))?,
            date_paid: r.try_get("date_paid").map_err(|e| db_err("lc.dp", e))?,
            si_number: r.try_get("si_number").map_err(|e| db_err("lc.si", e))?,
            amount: r.try_get("amount").map_err(|e| db_err("lc.amt", e))?,
            particulars: r.try_get("particulars").map_err(|e| db_err("lc.part", e))?,
            remarks: r.try_get("remarks").map_err(|e| db_err("lc.rem", e))?,
            load_reference: r.try_get("load_reference").map_err(|e| db_err("lc.lr", e))?,
            encoded_by: r.try_get("encoded_by").map_err(|e| db_err("lc.enc", e))?,
            created_at: r.try_get("created_at").map_err(|e| db_err("lc.ca", e))?,
        });
    }
    Ok(out)
}

async fn write_monthly_reports_tx(
    tx: &mut Transaction<'_, Sqlite>,
    reports: &[MonthlyReport],
) -> Result<(), String> {
    sqlx::query("DELETE FROM monthly_reports")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear monthly_reports", e))?;

    for rep in reports {
        let perf_json = json_string(&rep.performance, "performance")?;
        let pos_json = json_string(&rep.position, "position")?;
        let (m_date, m_venue, m_att, m_hl, m_act) = match &rep.meeting_minutes {
            Some(mm) => (
                Some(mm.date.clone()),
                Some(mm.venue.clone()),
                Some(json_string(&mm.attendees, "meeting.attendees")?),
                Some(json_string(&mm.highlights, "meeting.highlights")?),
                Some(json_string(&mm.action_items, "meeting.action_items")?),
            ),
            None => (None, None, None, None, None),
        };
        sqlx::query(
            "INSERT INTO monthly_reports (id, period, label, uploaded_at, version, prepared_by, noted_by, approved_by, performance_json, position_json, meeting_date, meeting_venue, meeting_attendees_json, meeting_highlights_json, meeting_action_items_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&rep.id)
        .bind(&rep.period)
        .bind(&rep.label)
        .bind(&rep.uploaded_at)
        .bind(rep.version as i64)
        .bind(&rep.signatories.prepared_by)
        .bind(&rep.signatories.noted_by)
        .bind(&rep.signatories.approved_by)
        .bind(&perf_json)
        .bind(&pos_json)
        .bind(&m_date)
        .bind(&m_venue)
        .bind(&m_att)
        .bind(&m_hl)
        .bind(&m_act)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert monthly_report", e))?;

        for (c_idx, cf) in rep.cash_flow_items.iter().enumerate() {
            sqlx::query(
                "INSERT INTO monthly_report_cash_flow_items (report_id, sort_order, category, section, label, cob_budget, actual, to_date, excess, utilization_rate, prior_to_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&rep.id)
            .bind(c_idx as i64)
            .bind(&cf.category)
            .bind(&cf.section)
            .bind(&cf.label)
            .bind(cf.cob_budget)
            .bind(cf.actual)
            .bind(cf.to_date)
            .bind(cf.excess)
            .bind(cf.utilization_rate)
            .bind(cf.prior_to_date)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert monthly_report_cash_flow_item", e))?;
        }

        for (s_idx, sl) in rep.subsidiary_ledgers.iter().enumerate() {
            sqlx::query(
                "INSERT INTO monthly_report_subsidiary_ledgers (report_id, sort_order, code, title, acct_group, parent_code, current_balance, previous_balance, delta) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&rep.id)
            .bind(s_idx as i64)
            .bind(&sl.code)
            .bind(&sl.title)
            .bind(&sl.group)
            .bind(&sl.parent_code)
            .bind(sl.current_balance)
            .bind(sl.previous_balance)
            .bind(sl.delta)
            .execute(&mut **tx)
            .await
            .map_err(|e| db_err("insert monthly_report_subsidiary_ledger", e))?;
        }
    }
    Ok(())
}

pub async fn sync_monthly_reports(
    pool: &SqlitePool,
    reports: &[MonthlyReport],
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin monthly_reports", e))?;
    write_monthly_reports_tx(&mut tx, reports).await?;
    tx.commit().await.map_err(|e| db_err("commit monthly_reports", e))
}

async fn read_monthly_reports(pool: &SqlitePool) -> Result<Vec<MonthlyReport>, String> {
    let mut cf_map: HashMap<String, Vec<CashFlowLine>> = HashMap::new();
    for r in sqlx::query(
        "SELECT report_id, category, section, label, cob_budget, actual, to_date, excess, utilization_rate, prior_to_date FROM monthly_report_cash_flow_items ORDER BY report_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read cash_flow_items", e))?
    {
        let rid: String = r.try_get("report_id").map_err(|e| db_err("cf.rid", e))?;
        cf_map.entry(rid).or_default().push(CashFlowLine {
            category: r.try_get("category").map_err(|e| db_err("cf.cat", e))?,
            section: r.try_get("section").map_err(|e| db_err("cf.sec", e))?,
            label: r.try_get("label").map_err(|e| db_err("cf.lbl", e))?,
            cob_budget: r.try_get("cob_budget").map_err(|e| db_err("cf.cob", e))?,
            actual: r.try_get("actual").map_err(|e| db_err("cf.act", e))?,
            to_date: r.try_get("to_date").map_err(|e| db_err("cf.td", e))?,
            excess: r.try_get("excess").map_err(|e| db_err("cf.exc", e))?,
            utilization_rate: r.try_get("utilization_rate").map_err(|e| db_err("cf.ur", e))?,
            prior_to_date: r.try_get("prior_to_date").map_err(|e| db_err("cf.ptd", e))?,
        });
    }

    let mut sl_map: HashMap<String, Vec<SubsidiaryAccount>> = HashMap::new();
    for r in sqlx::query(
        "SELECT report_id, code, title, acct_group, parent_code, current_balance, previous_balance, delta FROM monthly_report_subsidiary_ledgers ORDER BY report_id ASC, sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read subsidiary_ledgers", e))?
    {
        let rid: String = r.try_get("report_id").map_err(|e| db_err("sl.rid", e))?;
        sl_map.entry(rid).or_default().push(SubsidiaryAccount {
            code: r.try_get("code").map_err(|e| db_err("sl.code", e))?,
            title: r.try_get("title").map_err(|e| db_err("sl.title", e))?,
            group: r.try_get("acct_group").map_err(|e| db_err("sl.grp", e))?,
            parent_code: r.try_get("parent_code").map_err(|e| db_err("sl.pc", e))?,
            current_balance: r.try_get("current_balance").map_err(|e| db_err("sl.cb", e))?,
            previous_balance: r.try_get("previous_balance").map_err(|e| db_err("sl.pb", e))?,
            delta: r.try_get("delta").map_err(|e| db_err("sl.dl", e))?,
        });
    }

    let rows = sqlx::query(
        "SELECT id, period, label, uploaded_at, version, prepared_by, noted_by, approved_by, performance_json, position_json, meeting_date, meeting_venue, meeting_attendees_json, meeting_highlights_json, meeting_action_items_json FROM monthly_reports ORDER BY period ASC, version ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read monthly_reports", e))?;

    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        let id: String = r.try_get("id").map_err(|e| db_err("mr.id", e))?;
        let perf_raw: String = r.try_get("performance_json").map_err(|e| db_err("mr.perf", e))?;
        let pos_raw: String = r.try_get("position_json").map_err(|e| db_err("mr.pos", e))?;
        let m_date: Option<String> = r.try_get("meeting_date").map_err(|e| db_err("mr.md", e))?;
        let meeting_minutes = if let Some(date) = m_date {
            let venue: Option<String> = r.try_get("meeting_venue").map_err(|e| db_err("mr.mv", e))?;
            let att_raw: Option<String> = r.try_get("meeting_attendees_json").map_err(|e| db_err("mr.ma", e))?;
            let hl_raw: Option<String> = r.try_get("meeting_highlights_json").map_err(|e| db_err("mr.mh", e))?;
            let act_raw: Option<String> = r.try_get("meeting_action_items_json").map_err(|e| db_err("mr.mai", e))?;
            Some(MeetingRecord {
                date,
                venue: venue.unwrap_or_default(),
                attendees: att_raw
                    .as_deref()
                    .map(|s| parse_json(s, "meeting.attendees"))
                    .transpose()?
                    .unwrap_or_default(),
                highlights: hl_raw
                    .as_deref()
                    .map(|s| parse_json(s, "meeting.highlights"))
                    .transpose()?
                    .unwrap_or_default(),
                action_items: act_raw
                    .as_deref()
                    .map(|s| parse_json(s, "meeting.action_items"))
                    .transpose()?
                    .unwrap_or_default(),
            })
        } else {
            None
        };

        out.push(MonthlyReport {
            id: id.clone(),
            period: r.try_get("period").map_err(|e| db_err("mr.per", e))?,
            label: r.try_get("label").map_err(|e| db_err("mr.lbl", e))?,
            uploaded_at: r.try_get("uploaded_at").map_err(|e| db_err("mr.ua", e))?,
            version: r.try_get::<i64, _>("version").map_err(|e| db_err("mr.ver", e))?.max(1) as u32,
            signatories: Signatories {
                prepared_by: r.try_get("prepared_by").map_err(|e| db_err("mr.pb", e))?,
                noted_by: r.try_get("noted_by").map_err(|e| db_err("mr.nb", e))?,
                approved_by: r.try_get("approved_by").map_err(|e| db_err("mr.ab", e))?,
            },
            performance: parse_json(&perf_raw, "performance")?,
            position: parse_json(&pos_raw, "position")?,
            cash_flow_items: cf_map.remove(&id).unwrap_or_default(),
            subsidiary_ledgers: sl_map.remove(&id).unwrap_or_default(),
            meeting_minutes,
        });
    }
    Ok(out)
}

// ==========================================
// Deliverables, Assigned Tasks & Institutional PDFs
// ==========================================

async fn write_deliverables_tx(
    tx: &mut Transaction<'_, Sqlite>,
    snap: &DeliverablesStoreSnapshot,
) -> Result<(), String> {
    set_sequence_counters_tx(tx, "deliverable", &snap.sequence_counters).await?;
    sqlx::query("DELETE FROM deliverables")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear deliverables", e))?;

    for (idx, d) in snap.deliverables.iter().enumerate() {
        let days_json = json_string(&d.recurrence.days_of_week, "recurrence.days_of_week")?;
        sqlx::query(
            "INSERT INTO deliverables (id, sort_order, title, category, color, start_date, end_date, is_all_day, start_time, end_time, location, assigned_to, status, reminder, description, rec_frequency, rec_interval, rec_days_of_week_json, rec_end_type, rec_end_date, rec_count, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&d.id)
        .bind(idx as i64)
        .bind(&d.title)
        .bind(&d.category)
        .bind(&d.color)
        .bind(&d.start_date)
        .bind(&d.end_date)
        .bind(if d.is_all_day { 1i64 } else { 0i64 })
        .bind(&d.start_time)
        .bind(&d.end_time)
        .bind(&d.location)
        .bind(&d.assigned_to)
        .bind(&d.status)
        .bind(&d.reminder)
        .bind(&d.description)
        .bind(&d.recurrence.frequency)
        .bind(d.recurrence.interval as i64)
        .bind(&days_json)
        .bind(&d.recurrence.end_type)
        .bind(&d.recurrence.end_date)
        .bind(d.recurrence.count.map(|c| c as i64))
        .bind(&d.created_by)
        .bind(&d.created_at)
        .bind(&d.updated_at)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert deliverable", e))?;

        let mut ex_seen = std::collections::HashSet::new();
        for (e_idx, dt) in d.excluded_dates.iter().enumerate() {
            if ex_seen.insert(dt.as_str()) {
                sqlx::query("INSERT INTO deliverable_excluded_dates (deliverable_id, sort_order, date_ymd) VALUES (?, ?, ?)")
                    .bind(&d.id)
                    .bind(e_idx as i64)
                    .bind(dt)
                    .execute(&mut **tx)
                    .await
                    .map_err(|e| db_err("insert excluded_date", e))?;
            }
        }

        let mut comp_seen = std::collections::HashSet::new();
        for (c_idx, dt) in d.completed_dates.iter().enumerate() {
            if comp_seen.insert(dt.as_str()) {
                sqlx::query("INSERT INTO deliverable_completed_dates (deliverable_id, sort_order, date_ymd) VALUES (?, ?, ?)")
                    .bind(&d.id)
                    .bind(c_idx as i64)
                    .bind(dt)
                    .execute(&mut **tx)
                    .await
                    .map_err(|e| db_err("insert completed_date", e))?;
            }
        }
    }
    Ok(())
}

pub async fn sync_deliverables(
    pool: &SqlitePool,
    snap: &DeliverablesStoreSnapshot,
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin deliverables", e))?;
    write_deliverables_tx(&mut tx, snap).await?;
    tx.commit().await.map_err(|e| db_err("commit deliverables", e))
}

async fn read_deliverables(
    pool: &SqlitePool,
) -> Result<(Vec<DeliverableEvent>, HashMap<u32, u32>), String> {
    let counters = load_sequence_counters(pool, "deliverable").await?;

    let mut ex_map: HashMap<String, Vec<String>> = HashMap::new();
    for r in sqlx::query("SELECT deliverable_id, date_ymd FROM deliverable_excluded_dates ORDER BY deliverable_id ASC, sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read excluded_dates", e))?
    {
        let did: String = r.try_get("deliverable_id").map_err(|e| db_err("de.did", e))?;
        let d: String = r.try_get("date_ymd").map_err(|e| db_err("de.dt", e))?;
        ex_map.entry(did).or_default().push(d);
    }

    let mut comp_map: HashMap<String, Vec<String>> = HashMap::new();
    for r in sqlx::query("SELECT deliverable_id, date_ymd FROM deliverable_completed_dates ORDER BY deliverable_id ASC, sort_order ASC")
        .fetch_all(pool)
        .await
        .map_err(|e| db_err("read completed_dates", e))?
    {
        let did: String = r.try_get("deliverable_id").map_err(|e| db_err("dc.did", e))?;
        let d: String = r.try_get("date_ymd").map_err(|e| db_err("dc.dt", e))?;
        comp_map.entry(did).or_default().push(d);
    }

    let mut out = Vec::new();
    for r in sqlx::query(
        "SELECT id, title, category, color, start_date, end_date, is_all_day, start_time, end_time, location, assigned_to, status, reminder, description, rec_frequency, rec_interval, rec_days_of_week_json, rec_end_type, rec_end_date, rec_count, created_by, created_at, updated_at FROM deliverables ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read deliverables", e))?
    {
        let id: String = r.try_get("id").map_err(|e| db_err("del.id", e))?;
        let days_raw: String = r.try_get("rec_days_of_week_json").map_err(|e| db_err("del.days", e))?;
        let count_opt: Option<i64> = r.try_get("rec_count").map_err(|e| db_err("del.cnt", e))?;
        out.push(DeliverableEvent {
            id: id.clone(),
            title: r.try_get("title").map_err(|e| db_err("del.ti", e))?,
            category: r.try_get("category").map_err(|e| db_err("del.cat", e))?,
            color: r.try_get("color").map_err(|e| db_err("del.col", e))?,
            start_date: r.try_get("start_date").map_err(|e| db_err("del.sd", e))?,
            end_date: r.try_get("end_date").map_err(|e| db_err("del.ed", e))?,
            is_all_day: r.try_get::<i64, _>("is_all_day").map_err(|e| db_err("del.ad", e))? != 0,
            start_time: r.try_get("start_time").map_err(|e| db_err("del.st", e))?,
            end_time: r.try_get("end_time").map_err(|e| db_err("del.et", e))?,
            location: r.try_get("location").map_err(|e| db_err("del.loc", e))?,
            assigned_to: r.try_get("assigned_to").map_err(|e| db_err("del.at", e))?,
            status: r.try_get("status").map_err(|e| db_err("del.status", e))?,
            reminder: r.try_get("reminder").map_err(|e| db_err("del.rem", e))?,
            description: r.try_get("description").map_err(|e| db_err("del.desc", e))?,
            recurrence: RecurrenceRule {
                frequency: r.try_get("rec_frequency").map_err(|e| db_err("del.rf", e))?,
                interval: r.try_get::<i64, _>("rec_interval").map_err(|e| db_err("del.ri", e))?.max(1) as u32,
                days_of_week: parse_json(&days_raw, "recurrence.days_of_week")?,
                end_type: r.try_get("rec_end_type").map_err(|e| db_err("del.ret", e))?,
                end_date: r.try_get("rec_end_date").map_err(|e| db_err("del.red", e))?,
                count: count_opt.map(|c| c.max(0) as u32),
            },
            excluded_dates: ex_map.remove(&id).unwrap_or_default(),
            completed_dates: comp_map.remove(&id).unwrap_or_default(),
            created_by: r.try_get("created_by").map_err(|e| db_err("del.cb", e))?,
            created_at: r.try_get("created_at").map_err(|e| db_err("del.ca", e))?,
            updated_at: r.try_get("updated_at").map_err(|e| db_err("del.ua", e))?,
        });
    }
    Ok((out, counters))
}

async fn write_assigned_tasks_tx(
    tx: &mut Transaction<'_, Sqlite>,
    snap: &AssignedTasksStoreSnapshot,
) -> Result<(), String> {
    set_sequence_counters_tx(tx, "assigned_task", &snap.sequence_counters).await?;
    sqlx::query("DELETE FROM assigned_tasks")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear assigned_tasks", e))?;
    for (idx, t) in snap.tasks.iter().enumerate() {
        sqlx::query(
            "INSERT INTO assigned_tasks (id, sort_order, group_id, title, description, assigned_to_user_id, assigned_to_name, assigned_by_user_id, assigned_by_name, due_date, priority, status, personnel_remarks, created_at, updated_at, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&t.id)
        .bind(idx as i64)
        .bind(&t.group_id)
        .bind(&t.title)
        .bind(&t.description)
        .bind(&t.assigned_to_user_id)
        .bind(&t.assigned_to_name)
        .bind(&t.assigned_by_user_id)
        .bind(&t.assigned_by_name)
        .bind(&t.due_date)
        .bind(&t.priority)
        .bind(&t.status)
        .bind(&t.personnel_remarks)
        .bind(&t.created_at)
        .bind(&t.updated_at)
        .bind(&t.completed_at)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert assigned_task", e))?;
    }
    Ok(())
}

pub async fn sync_assigned_tasks(
    pool: &SqlitePool,
    snap: &AssignedTasksStoreSnapshot,
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin assigned_tasks", e))?;
    write_assigned_tasks_tx(&mut tx, snap).await?;
    tx.commit().await.map_err(|e| db_err("commit assigned_tasks", e))
}

async fn read_assigned_tasks(
    pool: &SqlitePool,
) -> Result<(Vec<AssignedTask>, HashMap<u32, u32>), String> {
    let counters = load_sequence_counters(pool, "assigned_task").await?;
    let mut out = Vec::new();
    for r in sqlx::query(
        "SELECT id, group_id, title, description, assigned_to_user_id, assigned_to_name, assigned_by_user_id, assigned_by_name, due_date, priority, status, personnel_remarks, created_at, updated_at, completed_at FROM assigned_tasks ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read assigned_tasks", e))?
    {
        out.push(AssignedTask {
            id: r.try_get("id").map_err(|e| db_err("at.id", e))?,
            group_id: r.try_get("group_id").map_err(|e| db_err("at.gid", e))?,
            title: r.try_get("title").map_err(|e| db_err("at.ti", e))?,
            description: r.try_get("description").map_err(|e| db_err("at.desc", e))?,
            assigned_to_user_id: r.try_get("assigned_to_user_id").map_err(|e| db_err("at.ati", e))?,
            assigned_to_name: r.try_get("assigned_to_name").map_err(|e| db_err("at.atn", e))?,
            assigned_by_user_id: r.try_get("assigned_by_user_id").map_err(|e| db_err("at.abi", e))?,
            assigned_by_name: r.try_get("assigned_by_name").map_err(|e| db_err("at.abn", e))?,
            due_date: r.try_get("due_date").map_err(|e| db_err("at.dd", e))?,
            priority: r.try_get("priority").map_err(|e| db_err("at.pr", e))?,
            status: r.try_get("status").map_err(|e| db_err("at.st", e))?,
            personnel_remarks: r.try_get("personnel_remarks").map_err(|e| db_err("at.rem", e))?,
            created_at: r.try_get("created_at").map_err(|e| db_err("at.ca", e))?,
            updated_at: r.try_get("updated_at").map_err(|e| db_err("at.ua", e))?,
            completed_at: r.try_get("completed_at").map_err(|e| db_err("at.cmp", e))?,
        });
    }
    Ok((out, counters))
}

async fn write_institutional_pdfs_tx(
    tx: &mut Transaction<'_, Sqlite>,
    items: &[InstitutionalPdfDocument],
) -> Result<(), String> {
    sqlx::query("DELETE FROM institutional_pdfs")
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("clear institutional_pdfs", e))?;
    for (idx, doc) in items.iter().enumerate() {
        sqlx::query(
            "INSERT INTO institutional_pdfs (id, sort_order, category, title, reference_no, date_issued, original_filename, stored_filename, file_size_bytes, content_type, uploaded_by_name, uploaded_by_username, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&doc.id)
        .bind(idx as i64)
        .bind(&doc.category)
        .bind(&doc.title)
        .bind(&doc.reference_no)
        .bind(&doc.date_issued)
        .bind(&doc.original_filename)
        .bind(&doc.stored_filename)
        .bind(doc.file_size_bytes as i64)
        .bind(&doc.content_type)
        .bind(&doc.uploaded_by_name)
        .bind(&doc.uploaded_by_username)
        .bind(&doc.uploaded_at)
        .execute(&mut **tx)
        .await
        .map_err(|e| db_err("insert institutional_pdf", e))?;
    }
    Ok(())
}

pub async fn sync_institutional_pdfs(
    pool: &SqlitePool,
    items: &[InstitutionalPdfDocument],
) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(|e| db_err("begin institutional_pdfs", e))?;
    write_institutional_pdfs_tx(&mut tx, items).await?;
    tx.commit().await.map_err(|e| db_err("commit institutional_pdfs", e))
}

async fn read_institutional_pdfs(pool: &SqlitePool) -> Result<Vec<InstitutionalPdfDocument>, String> {
    let rows = sqlx::query(
        "SELECT id, category, title, reference_no, date_issued, original_filename, stored_filename, file_size_bytes, content_type, uploaded_by_name, uploaded_by_username, uploaded_at FROM institutional_pdfs ORDER BY sort_order ASC",
    )
    .fetch_all(pool)
    .await
    .map_err(|e| db_err("read institutional_pdfs", e))?;
    let mut out = Vec::with_capacity(rows.len());
    for r in rows {
        out.push(InstitutionalPdfDocument {
            id: r.try_get("id").map_err(|e| db_err("pdf.id", e))?,
            category: r.try_get("category").map_err(|e| db_err("pdf.cat", e))?,
            title: r.try_get("title").map_err(|e| db_err("pdf.ti", e))?,
            reference_no: r.try_get("reference_no").map_err(|e| db_err("pdf.ref", e))?,
            date_issued: r.try_get("date_issued").map_err(|e| db_err("pdf.di", e))?,
            original_filename: r.try_get("original_filename").map_err(|e| db_err("pdf.of", e))?,
            stored_filename: r.try_get("stored_filename").map_err(|e| db_err("pdf.sf", e))?,
            file_size_bytes: r.try_get::<i64, _>("file_size_bytes").map_err(|e| db_err("pdf.sz", e))?.max(0) as u64,
            content_type: r.try_get("content_type").map_err(|e| db_err("pdf.ct", e))?,
            uploaded_by_name: r.try_get("uploaded_by_name").map_err(|e| db_err("pdf.ubn", e))?,
            uploaded_by_username: r.try_get("uploaded_by_username").map_err(|e| db_err("pdf.ubu", e))?,
            uploaded_at: r.try_get("uploaded_at").map_err(|e| db_err("pdf.ua", e))?,
        });
    }
    Ok(out)
}
