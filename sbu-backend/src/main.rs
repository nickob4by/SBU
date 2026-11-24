mod auth;
mod db;
mod models;
mod account_export;
mod excel_parser;
#[cfg(any(debug_assertions, test))]
mod seed_barangays;
mod storage;
mod provisioning;
#[cfg(any(debug_assertions, test))]
mod development_accounts;

use auth::{AuthRateLimiter, AuthenticatedUser};
use axum::{
    body::Bytes,
    extract::{DefaultBodyLimit, FromRequest, Multipart, Path, Query, Request, State},
    http::{
        header::{
            HeaderName, HeaderValue, AUTHORIZATION, CACHE_CONTROL, CONTENT_DISPOSITION,
            CONTENT_TYPE, REFERRER_POLICY, X_CONTENT_TYPE_OPTIONS, X_FRAME_OPTIONS,
        },
        HeaderMap, Method, StatusCode,
    },
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{delete, get, patch, post, put},
    Json, Router,
};
use models::*;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    net::SocketAddr,
    path::PathBuf,
    sync::{Arc, RwLock},
};
use tower_http::cors::CorsLayer;

#[derive(Clone)]
pub struct AppState {
    pub projects: Vec<Project>,
    pub projects_store_path: Option<PathBuf>,
    pub service_memos: Vec<ServiceMemo>,
    pub service_memos_store_path: Option<PathBuf>,
    pub travel_schedules: Vec<FieldTravelSchedule>,
    pub travel_sequence_counters: HashMap<u32, u32>,
    pub ta_sequence_counters: HashMap<u32, u32>,
    pub allowance_rate_config: AllowanceRateConfig,
    pub travel_store_path: Option<PathBuf>,
    pub barangay_visits: Vec<BarangayVisit>,
    pub barangay_visits_store_path: Option<PathBuf>,
    pub mco_accounts: Vec<McoAccount>,
    pub mco_accounts_store_path: Option<PathBuf>,
    pub institutional_docs: Vec<InstitutionalDoc>,
    pub institutional_pdfs: Vec<InstitutionalPdfDocument>,
    pub institutional_pdfs_store_path: Option<PathBuf>,
    pub institutional_pdf_storage_dir: Option<PathBuf>,
    pub travel_requests: Vec<TravelAllowanceRequest>,
    pub personnel_accounts: Vec<PersonnelAccount>,
    pub personnel_store_path: Option<PathBuf>,
    pub rate_limiter: AuthRateLimiter,
    pub personnel_types: Vec<PersonnelType>,
    pub personnel_types_store_path: Option<PathBuf>,
    pub project_batches: Vec<ProjectBatch>,
    pub project_batches_store_path: Option<PathBuf>,
    pub barangays_list: Vec<BarangayItem>,
    pub barangays_store_path: Option<PathBuf>,
    pub unit_movements: Vec<UnitMovement>,
    pub unit_movements_store_path: Option<PathBuf>,
    pub monthly_reports: Vec<MonthlyReport>,
    pub monthly_reports_store_path: Option<PathBuf>,
    pub load_collections: Vec<LoadCollectionRecord>,
    pub load_collections_store_path: Option<PathBuf>,
    pub deliverables: Vec<DeliverableEvent>,
    pub deliverable_sequence_counters: HashMap<u32, u32>,
    pub deliverables_store_path: Option<PathBuf>,
    pub assigned_tasks: Vec<AssignedTask>,
    pub assigned_task_sequence_counters: HashMap<u32, u32>,
    pub assigned_tasks_store_path: Option<PathBuf>,
    pub account_status_snapshots: HashMap<String, AccountStatusSnapshot>,
    pub account_status_store_path: Option<PathBuf>,
    pub db_pool: Option<sqlx::SqlitePool>,
}

enum PendingWrite {
    Projects {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<Project>,
    },
    ServiceMemos {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        snap: ServiceMemosStoreSnapshot,
    },
    FieldTravel {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        snap: FieldTravelStoreSnapshot,
    },
    BarangayVisits {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<BarangayVisit>,
    },
    McoAccounts {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<McoAccount>,
    },
    InstitutionalPdfs {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<InstitutionalPdfDocument>,
    },
    PersonnelAccounts {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<PersonnelAccount>,
        json_snap: PersonnelStoreSnapshot,
    },
    PersonnelTypes {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<PersonnelType>,
    },
    ProjectBatches {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<ProjectBatch>,
    },
    Barangays {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<BarangayItem>,
    },
    UnitMovements {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<UnitMovement>,
    },
    MonthlyReports {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<MonthlyReport>,
    },
    LoadCollections {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        items: Vec<LoadCollectionRecord>,
    },
    Deliverables {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        snap: DeliverablesStoreSnapshot,
    },
    AssignedTasks {
        pool: Option<sqlx::SqlitePool>,
        path: Option<PathBuf>,
        snap: AssignedTasksStoreSnapshot,
    },
    AccountStatusUpsert {
        pool: Option<sqlx::SqlitePool>,
        json: Option<(PathBuf, AccountStatusSnapshotsStore)>,
        snapshot: AccountStatusSnapshot,
    },
    AccountStatusRecordUpdate {
        pool: Option<sqlx::SqlitePool>,
        json: Option<(PathBuf, AccountStatusSnapshotsStore)>,
        period: String,
        record: AccountStatusRecord,
    },
    AccountStatusDelete {
        pool: Option<sqlx::SqlitePool>,
        json: Option<(PathBuf, AccountStatusSnapshotsStore)>,
        period: String,
    },
}

async fn persist_json_opt<T: Serialize + Clone + Send + 'static>(
    path_opt: Option<PathBuf>,
    snapshot: &T,
) -> Result<(), (StatusCode, Json<serde_json::Value>)> {
    if let Some(path) = path_opt {
        storage::atomic_write_json(&path, snapshot)
            .await
            .map_err(|err| storage::persist_error_response(&err))?;
    }
    Ok(())
}

async fn persist_pending(
    pending: Option<PendingWrite>,
) -> Result<(), (StatusCode, Json<serde_json::Value>)> {
    let Some(write) = pending else {
        return Ok(());
    };
    let map_db = |err: String| storage::persist_error_response(&err);
    match write {
        PendingWrite::Projects { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_projects(&pool, &items).await.map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::ServiceMemos { pool, path, snap } => {
            if let Some(pool) = pool {
                db::sync_service_memos(&pool, &snap.service_memos)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &snap).await?;
        }
        PendingWrite::FieldTravel { pool, path, snap } => {
            if let Some(pool) = pool {
                db::sync_field_travel(&pool, &snap).await.map_err(map_db)?;
            }
            persist_json_opt(path, &snap).await?;
        }
        PendingWrite::BarangayVisits { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_barangay_visits(&pool, &items)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::McoAccounts { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_mco_accounts(&pool, &items).await.map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::InstitutionalPdfs { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_institutional_pdfs(&pool, &items)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::PersonnelAccounts {
            pool,
            path,
            items,
            json_snap,
        } => {
            if let Some(pool) = pool {
                db::sync_personnel_accounts(&pool, &items)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &json_snap).await?;
        }
        PendingWrite::PersonnelTypes { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_personnel_types(&pool, &items)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::ProjectBatches { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_project_batches(&pool, &items)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::Barangays { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_barangays(&pool, &items).await.map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::UnitMovements { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_unit_movements(&pool, &items)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::MonthlyReports { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_monthly_reports(&pool, &items)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::LoadCollections { pool, path, items } => {
            if let Some(pool) = pool {
                db::sync_load_collections(&pool, &items)
                    .await
                    .map_err(map_db)?;
            }
            persist_json_opt(path, &items).await?;
        }
        PendingWrite::Deliverables { pool, path, snap } => {
            if let Some(pool) = pool {
                db::sync_deliverables(&pool, &snap).await.map_err(map_db)?;
            }
            persist_json_opt(path, &snap).await?;
        }
        PendingWrite::AssignedTasks { pool, path, snap } => {
            if let Some(pool) = pool {
                db::sync_assigned_tasks(&pool, &snap).await.map_err(map_db)?;
            }
            persist_json_opt(path, &snap).await?;
        }
        PendingWrite::AccountStatusUpsert {
            pool,
            json,
            snapshot,
        } => {
            if let Some(pool) = pool {
                db::upsert_account_status_snapshot(&pool, &snapshot)
                    .await
                    .map_err(map_db)?;
            }
            if let Some((path, full_store)) = json {
                persist_json_opt(Some(path), &full_store).await?;
            }
        }
        PendingWrite::AccountStatusRecordUpdate {
            pool,
            json,
            period,
            record,
        } => {
            if let Some(pool) = pool {
                db::update_single_account_status_record(&pool, &period, &record)
                    .await
                    .map_err(map_db)?;
            }
            if let Some((path, full_store)) = json {
                persist_json_opt(Some(path), &full_store).await?;
            }
        }
        PendingWrite::AccountStatusDelete { pool, json, period } => {
            if let Some(pool) = pool {
                db::delete_account_status_period(&pool, &period)
                    .await
                    .map_err(map_db)?;
            }
            if let Some((path, full_store)) = json {
                persist_json_opt(Some(path), &full_store).await?;
            }
        }
    }
    Ok(())
}

fn clear_json_store_paths(app: &mut AppState) {
    app.projects_store_path = None;
    app.service_memos_store_path = None;
    app.travel_store_path = None;
    app.barangay_visits_store_path = None;
    app.mco_accounts_store_path = None;
    app.institutional_pdfs_store_path = None;
    app.personnel_store_path = None;
    app.personnel_types_store_path = None;
    app.project_batches_store_path = None;
    app.barangays_store_path = None;
    app.unit_movements_store_path = None;
    app.monthly_reports_store_path = None;
    app.load_collections_store_path = None;
    app.deliverables_store_path = None;
    app.assigned_tasks_store_path = None;
    app.account_status_store_path = None;
}

fn prepare_projects_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.projects_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::Projects {
        pool: app.db_pool.clone(),
        path: app.projects_store_path.clone(),
        items: app.projects.clone(),
    })
}

fn prepare_unit_movements_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.unit_movements_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::UnitMovements {
        pool: app.db_pool.clone(),
        path: app.unit_movements_store_path.clone(),
        items: app.unit_movements.clone(),
    })
}

fn prepare_barangay_visits_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.barangay_visits_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::BarangayVisits {
        pool: app.db_pool.clone(),
        path: app.barangay_visits_store_path.clone(),
        items: app.barangay_visits.clone(),
    })
}

fn prepare_mco_accounts_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.mco_accounts_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::McoAccounts {
        pool: app.db_pool.clone(),
        path: app.mco_accounts_store_path.clone(),
        items: app.mco_accounts.clone(),
    })
}

fn prepare_institutional_pdfs_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.institutional_pdfs_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::InstitutionalPdfs {
        pool: app.db_pool.clone(),
        path: app.institutional_pdfs_store_path.clone(),
        items: app.institutional_pdfs.clone(),
    })
}

fn prepare_personnel_types_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.personnel_types_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::PersonnelTypes {
        pool: app.db_pool.clone(),
        path: app.personnel_types_store_path.clone(),
        items: app.personnel_types.clone(),
    })
}

fn prepare_project_batches_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.project_batches_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::ProjectBatches {
        pool: app.db_pool.clone(),
        path: app.project_batches_store_path.clone(),
        items: app.project_batches.clone(),
    })
}

fn prepare_barangays_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.barangays_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::Barangays {
        pool: app.db_pool.clone(),
        path: app.barangays_store_path.clone(),
        items: app.barangays_list.clone(),
    })
}

fn load_vec_store<T>(
    target: &mut Vec<T>,
    path_slot: &mut Option<PathBuf>,
    path: &PathBuf,
    label: &str,
) where
    T: for<'de> Deserialize<'de>,
{
    *path_slot = Some(path.clone());
    if !path.exists() {
        return;
    }
    match std::fs::read_to_string(path) {
        Ok(raw) => match serde_json::from_str::<Vec<T>>(&raw) {
            Ok(items) => {
                *target = items;
            }
            Err(err) => {
                eprintln!(
                    "[storage] Failed to parse {} store '{}': {}",
                    label,
                    path.display(),
                    err
                );
            }
        },
        Err(err) => {
            eprintln!(
                "[storage] Failed to read {} store '{}': {}",
                label,
                path.display(),
                err
            );
        }
    }
}

const MAX_PROOF_PHOTOS_PER_UNIT: usize = 3;
const MAX_PROOF_PHOTO_DECODED_BYTES: usize = 500 * 1024;

fn decode_base64_strict(input: &str) -> Result<Vec<u8>, String> {
    let cleaned: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if cleaned.is_empty() || cleaned.len() % 4 != 0 {
        return Err("Invalid base64 image encoding.".to_string());
    }
    let max_b64_len = ((MAX_PROOF_PHOTO_DECODED_BYTES + 2) / 3) * 4 + 16;
    if cleaned.len() > max_b64_len {
        return Err("Proof photo exceeds the 500 KB maximum decoded size.".to_string());
    }

    let val = |b: u8| -> Result<u8, String> {
        match b {
            b'A'..=b'Z' => Ok(b - b'A'),
            b'a'..=b'z' => Ok(b - b'a' + 26),
            b'0'..=b'9' => Ok(b - b'0' + 52),
            b'+' => Ok(62),
            b'/' => Ok(63),
            _ => Err("Invalid character in base64 image payload.".to_string()),
        }
    };

    let mut out = Vec::with_capacity((cleaned.len() / 4) * 3);
    let chunks = cleaned.chunks_exact(4);
    let total_chunks = chunks.len();
    for (idx, chunk) in chunks.enumerate() {
        let is_last = idx + 1 == total_chunks;
        let a = val(chunk[0])?;
        let b = val(chunk[1])?;
        if chunk[2] == b'=' {
            if !is_last || chunk[3] != b'=' {
                return Err("Malformed base64 padding.".to_string());
            }
            out.push((a << 2) | (b >> 4));
        } else if chunk[3] == b'=' {
            if !is_last {
                return Err("Malformed base64 padding.".to_string());
            }
            let c = val(chunk[2])?;
            out.push((a << 2) | (b >> 4));
            out.push((b << 4) | (c >> 2));
        } else {
            let c = val(chunk[2])?;
            let d = val(chunk[3])?;
            out.push((a << 2) | (b >> 4));
            out.push((b << 4) | (c >> 2));
            out.push((c << 6) | d);
        }
    }
    Ok(out)
}

fn validate_proof_photo_item(photo: &ProofPhoto, context_label: &str) -> Result<(), String> {
    let url = photo.photo_url.trim();
    let (expected_kind, b64_payload) = if let Some(rest) = url.strip_prefix("data:image/jpeg;base64,") {
        ("jpeg", rest)
    } else if let Some(rest) = url.strip_prefix("data:image/png;base64,") {
        ("png", rest)
    } else if let Some(rest) = url.strip_prefix("data:image/webp;base64,") {
        ("webp", rest)
    } else {
        return Err(format!(
            "{} proof photo must be a base64 JPEG, PNG, or WebP data URL.",
            context_label
        ));
    };

    let decoded = decode_base64_strict(b64_payload)?;
    if decoded.len() > MAX_PROOF_PHOTO_DECODED_BYTES {
        return Err(format!(
            "{} proof photo exceeds the 500 KB maximum size.",
            context_label
        ));
    }

    let valid_magic = match expected_kind {
        "jpeg" => decoded.len() >= 3 && decoded[0..3] == [0xFF, 0xD8, 0xFF],
        "png" => {
            decoded.len() >= 8 && decoded[0..8] == [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]
        }
        "webp" => decoded.len() >= 12 && &decoded[0..4] == b"RIFF" && &decoded[8..12] == b"WEBP",
        _ => false,
    };

    if !valid_magic {
        return Err(format!(
            "{} proof photo bytes do not match a valid {} image.",
            context_label,
            expected_kind.to_ascii_uppercase()
        ));
    }

    Ok(())
}

fn validate_proof_photos_slice(
    photos: &[ProofPhoto],
    context_label: &str,
) -> Result<(), (StatusCode, Json<serde_json::Value>)> {
    if photos.len() > MAX_PROOF_PHOTOS_PER_UNIT {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": format!(
                    "{} can attach at most {} proof photos.",
                    context_label, MAX_PROOF_PHOTOS_PER_UNIT
                )
            })),
        ));
    }
    for photo in photos {
        if let Err(msg) = validate_proof_photo_item(photo, context_label) {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": msg })),
            ));
        }
    }
    Ok(())
}

fn administrator_subtabs() -> Vec<String> {
    vec![
        "overview".to_string(),
        "tech-alerts".to_string(),
        "tech-my-memos".to_string(),
        "tech-memos".to_string(),
        "tech-movements".to_string(),
        "tech-movements-edit".to_string(),
        "tech-travels".to_string(),
        "tech-barangay".to_string(),
        "tech-barangay-edit".to_string(),
        "tech-tagging".to_string(),
        "tech-tagging-edit".to_string(),
        "fin-reports".to_string(),
        "fin-efficiency".to_string(),
        "fin-load-collection".to_string(),
        "fin-load-collection-edit".to_string(),
        "inst-highlights".to_string(),
        "inst-minutes".to_string(),
        "inst-policies".to_string(),
        "inst-resolutions".to_string(),
        "inst-nea".to_string(),
        "req-travel-allowance".to_string(),
        "req-travel-allowance-approve".to_string(),
        "gen-projects".to_string(),
        "general-calendar".to_string(),
        "general-calendar-edit".to_string(),
        "general-calendar-secretary".to_string(),
        "general-my-tasks".to_string(),
        "admin-accounts".to_string(),
        "admin-categories".to_string(),
        "admin-batches-barangays".to_string(),
        "admin-allowance-rates".to_string(),
    ]
}

// Production and legacy imports start empty; master references require owner setup.
// Do not derive this from development fixtures: every new field must be reviewed here.
fn runtime_state() -> AppState {
    AppState {
        projects: Vec::new(),
        projects_store_path: None,
        service_memos: Vec::new(),
        service_memos_store_path: None,
        travel_schedules: Vec::new(),
        travel_sequence_counters: HashMap::new(),
        ta_sequence_counters: HashMap::new(),
        allowance_rate_config: AllowanceRateConfig { base_daily_rate: 0.0, overnight_multiplier: 1.0, via_gensan_multiplier: 1.0, location_multipliers: Vec::new(), updated_at: String::new(), updated_by: String::new() },
        travel_store_path: None,
        barangay_visits: Vec::new(),
        barangay_visits_store_path: None,
        mco_accounts: Vec::new(),
        mco_accounts_store_path: None,
        institutional_docs: Vec::new(),
        institutional_pdfs: Vec::new(),
        institutional_pdfs_store_path: None,
        institutional_pdf_storage_dir: None,
        travel_requests: Vec::new(),
        personnel_accounts: Vec::new(),
        personnel_store_path: None,
        rate_limiter: AuthRateLimiter::default(),
        personnel_types: Vec::new(),
        personnel_types_store_path: None,
        project_batches: Vec::new(),
        project_batches_store_path: None,
        barangays_list: Vec::new(),
        barangays_store_path: None,
        unit_movements: Vec::new(),
        unit_movements_store_path: None,
        monthly_reports: Vec::new(),
        monthly_reports_store_path: None,
        load_collections: Vec::new(),
        load_collections_store_path: None,
        deliverables: Vec::new(),
        deliverable_sequence_counters: HashMap::new(),
        deliverables_store_path: None,
        assigned_tasks: Vec::new(),
        assigned_task_sequence_counters: HashMap::new(),
        assigned_tasks_store_path: None,
        account_status_snapshots: HashMap::new(),
        account_status_store_path: None,
        db_pool: None,
    }
}

#[cfg(any(debug_assertions, test))]
fn seed_data() -> AppState {
    let projects = vec![
        Project {
            id: "PRJ-001".to_string(),
            name: "Solar Grid Phase 1 (Digos City Mini-Grid)".to_string(),
            location: "Digos City, Davao del Sur".to_string(),
            capacity_kwp: 50.0,
            date_implemented: "2025-01-15".to_string(),
            batch: "Batch 1".to_string(),
            status: "Fully Operational".to_string(),
            active_mco_count: 245,
            active_agents: 4,
            collection_efficiency: 94.8,
        },
        Project {
            id: "PRJ-002".to_string(),
            name: "Solar Home System (SHS) Rollout Matanao".to_string(),
            location: "Matanao, Davao del Sur".to_string(),
            capacity_kwp: 15.0,
            date_implemented: "2025-06-20".to_string(),
            batch: "Batch 2".to_string(),
            status: "Monitoring Phase".to_string(),
            active_mco_count: 180,
            active_agents: 3,
            collection_efficiency: 89.2,
        },
        Project {
            id: "PRJ-003".to_string(),
            name: "Bansalan Highland Solar Off-Grid Cluster".to_string(),
            location: "Bansalan, Davao del Sur".to_string(),
            capacity_kwp: 35.0,
            date_implemented: "2025-09-10".to_string(),
            batch: "Batch 1".to_string(),
            status: "Fully Operational".to_string(),
            active_mco_count: 165,
            active_agents: 3,
            collection_efficiency: 91.5,
        },
        Project {
            id: "PRJ-004".to_string(),
            name: "Malalag Coastal Solar Island Project".to_string(),
            location: "Malalag, Davao del Sur".to_string(),
            capacity_kwp: 25.0,
            date_implemented: "2025-11-04".to_string(),
            batch: "Batch 2".to_string(),
            status: "Monitoring Phase".to_string(),
            active_mco_count: 120,
            active_agents: 2,
            collection_efficiency: 88.0,
        },
        Project {
            id: "PRJ-005".to_string(),
            name: "Kiblawan Agri-Solar Micro-Grid Phase 2".to_string(),
            location: "Kiblawan, Davao del Sur".to_string(),
            capacity_kwp: 40.0,
            date_implemented: "2026-02-18".to_string(),
            batch: "Batch 3".to_string(),
            status: "Under Expansion".to_string(),
            active_mco_count: 95,
            active_agents: 2,
            collection_efficiency: 93.1,
        },
    ];

    let service_memos: Vec<ServiceMemo> = Vec::new();

    let travel_schedules = vec![
        FieldTravelSchedule {
            id: "SBU-TR-2026-0001".to_string(),
            travel_id: "SBU-TR-2026-0001".to_string(),
            coordinator_id: "PERS-002".to_string(),
            coordinator_username: "engr.delacruz".to_string(),
            coordinator_name: "Engr. Jerry Dela Cruz".to_string(),
            start_date: "2026-11-16".to_string(),
            end_date: "2026-11-18".to_string(),
            default_project_batch: "Window 1".to_string(),
            transportation: "SBU Service Vehicle".to_string(),
            general_purpose: "Quarterly Preventive Maintenance, Inverter Audit & Barangay Coordination".to_string(),
            general_remarks: "Coordinate with barangay officials prior to morning site arrival.".to_string(),
            status: "Saved - Awaiting Travel Allowance Request".to_string(),
            linked_allowance_request_id: None,
            itinerary_items: vec![
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0001-1".to_string(),
                    travel_id: "SBU-TR-2026-0001".to_string(),
                    visit_date: "2026-11-16".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "11:30".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Goma, Digos".to_string(),
                    planned_activities: "Inspect SHS inverters, clean PV arrays, and verify meter readings.".to_string(),
                    is_overnight: false,
                    remarks: "Morning visit — Purok 3 cluster".to_string(),
                },
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0001-2".to_string(),
                    travel_id: "SBU-TR-2026-0001".to_string(),
                    visit_date: "2026-11-16".to_string(),
                    start_time: "13:30".to_string(),
                    end_time: "16:30".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Binaton, Digos".to_string(),
                    planned_activities: "Follow up dormant accounts and check battery charge controllers.".to_string(),
                    is_overnight: false,
                    remarks: "Afternoon cluster inspection".to_string(),
                },
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0001-3".to_string(),
                    travel_id: "SBU-TR-2026-0001".to_string(),
                    visit_date: "2026-11-17".to_string(),
                    start_time: "09:00".to_string(),
                    end_time: "17:00".to_string(),
                    project_batch: "Window 2 - Yamog".to_string(),
                    barangay: "Asbang, Matanao".to_string(),
                    planned_activities: "Full-day microgrid battery bank calibration and MCO re-orientation.".to_string(),
                    is_overnight: true,
                    remarks: "Overnight stay in Matanao sub-office".to_string(),
                },
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0001-4".to_string(),
                    travel_id: "SBU-TR-2026-0001".to_string(),
                    visit_date: "2026-11-18".to_string(),
                    start_time: "08:30".to_string(),
                    end_time: "12:00".to_string(),
                    project_batch: "Window 2 - Yamog".to_string(),
                    barangay: "Dongan Pekong, Matanao".to_string(),
                    planned_activities: "Replace faulty charge controller and gather MCO sign-offs.".to_string(),
                    is_overnight: false,
                    remarks: "Return to Digos HQ after lunch".to_string(),
                },
            ],
            amendment_logs: Vec::new(),
            cancellation_reason: None,
            created_at: "2026-11-14 09:15".to_string(),
            updated_at: "2026-11-14 09:15".to_string(),
        },
        FieldTravelSchedule {
            id: "SBU-TR-2026-0002".to_string(),
            travel_id: "SBU-TR-2026-0002".to_string(),
            coordinator_id: "PERS-002".to_string(),
            coordinator_username: "engr.delacruz".to_string(),
            coordinator_name: "Engr. Jerry Dela Cruz".to_string(),
            start_date: "2026-11-19".to_string(),
            end_date: "2026-11-20".to_string(),
            default_project_batch: "Window 2 - NPC".to_string(),
            transportation: "Motorcycle".to_string(),
            general_purpose: "Kiblawan Collection Reconciliation & Dormant Unit Tagging".to_string(),
            general_remarks: "Draft itinerary pending confirmation with barangay treasurer.".to_string(),
            status: "Draft".to_string(),
            linked_allowance_request_id: None,
            itinerary_items: vec![
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0002-1".to_string(),
                    travel_id: "SBU-TR-2026-0002".to_string(),
                    visit_date: "2026-11-19".to_string(),
                    start_time: "08:30".to_string(),
                    end_time: "15:00".to_string(),
                    project_batch: "Window 2 - NPC".to_string(),
                    barangay: "Tacub, Kiblawan".to_string(),
                    planned_activities: "Audit MCO payment ledgers and inspect disconnected units.".to_string(),
                    is_overnight: false,
                    remarks: "Bring handheld meter tester".to_string(),
                },
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0002-2".to_string(),
                    travel_id: "SBU-TR-2026-0002".to_string(),
                    visit_date: "2026-11-20".to_string(),
                    start_time: "09:00".to_string(),
                    end_time: "14:00".to_string(),
                    project_batch: "Window 2 - NPC".to_string(),
                    barangay: "Kimlawis, Kiblawan".to_string(),
                    planned_activities: "Meet barangay agent and validate dormant household list.".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                },
            ],
            amendment_logs: Vec::new(),
            cancellation_reason: None,
            created_at: "2026-11-15 14:20".to_string(),
            updated_at: "2026-11-15 14:20".to_string(),
        },
        FieldTravelSchedule {
            id: "SBU-TR-2026-0003".to_string(),
            travel_id: "SBU-TR-2026-0003".to_string(),
            coordinator_id: "PERS-001".to_string(),
            coordinator_username: "admin".to_string(),
            coordinator_name: "DASURECO SBU Administrator".to_string(),
            start_date: "2026-11-17".to_string(),
            end_date: "2026-11-19".to_string(),
            default_project_batch: "NEA-PVM".to_string(),
            transportation: "Cooperative Pool Vehicle".to_string(),
            general_purpose: "Executive Field Audit & Malita Coastal Cluster Monitoring".to_string(),
            general_remarks: "Linked to approved field monitoring allowance.".to_string(),
            status: "Linked to Travel Allowance Request".to_string(),
            linked_allowance_request_id: Some("SBU-TA-2026-0001".to_string()),
            itinerary_items: vec![
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0003-1".to_string(),
                    travel_id: "SBU-TR-2026-0003".to_string(),
                    visit_date: "2026-11-17".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "12:00".to_string(),
                    project_batch: "NEA-PVM".to_string(),
                    barangay: "Little Baguio, Malita".to_string(),
                    planned_activities: "Inspect newly commissioned MPPT units and interview MCOs.".to_string(),
                    is_overnight: false,
                    remarks: "Coordinate with Malita sub-office".to_string(),
                },
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0003-2".to_string(),
                    travel_id: "SBU-TR-2026-0003".to_string(),
                    visit_date: "2026-11-18".to_string(),
                    start_time: "09:00".to_string(),
                    end_time: "16:30".to_string(),
                    project_batch: "NEA-PVM".to_string(),
                    barangay: "Demoloc, Malita".to_string(),
                    planned_activities: "Barangay council briefing and spare battery inventory check.".to_string(),
                    is_overnight: true,
                    remarks: "Overnight in Malita Poblacion".to_string(),
                },
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0003-3".to_string(),
                    travel_id: "SBU-TR-2026-0003".to_string(),
                    visit_date: "2026-11-19".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "11:30".to_string(),
                    project_batch: "NEA-PVM".to_string(),
                    barangay: "Pangaleon, Malita".to_string(),
                    planned_activities: "Verify voltage telemetry and collect monthly agent remittance logs.".to_string(),
                    is_overnight: false,
                    remarks: "Return transit afternoon".to_string(),
                },
            ],
            amendment_logs: Vec::new(),
            cancellation_reason: None,
            created_at: "2026-11-13 10:00".to_string(),
            updated_at: "2026-11-13 10:00".to_string(),
        },
        FieldTravelSchedule {
            id: "SBU-TR-2026-0004".to_string(),
            travel_id: "SBU-TR-2026-0004".to_string(),
            coordinator_id: "PERS-003".to_string(),
            coordinator_username: "tech.santos".to_string(),
            coordinator_name: "Reynaldo Santos".to_string(),
            start_date: "2026-11-12".to_string(),
            end_date: "2026-11-13".to_string(),
            default_project_batch: "Window 2 - Yamog".to_string(),
            transportation: "SBU Service Vehicle".to_string(),
            general_purpose: "Barangay Microgrid Visit & Meter Inspection".to_string(),
            general_remarks: "Carry calibrated clamp meter and seal kit.".to_string(),
            status: "Linked to Travel Allowance Request".to_string(),
            linked_allowance_request_id: Some("SBU-TA-2026-0002".to_string()),
            itinerary_items: vec![
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0004-1".to_string(),
                    travel_id: "SBU-TR-2026-0004".to_string(),
                    visit_date: "2026-11-12".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "17:00".to_string(),
                    project_batch: "Window 2 - Yamog".to_string(),
                    barangay: "Asbang, Matanao".to_string(),
                    planned_activities: "Inspect microgrid distribution panel and calibrate MCO meters.".to_string(),
                    is_overnight: true,
                    remarks: "Overnight coordination with barangay council".to_string(),
                },
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0004-2".to_string(),
                    travel_id: "SBU-TR-2026-0004".to_string(),
                    visit_date: "2026-11-13".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "13:00".to_string(),
                    project_batch: "Window 2 - Yamog".to_string(),
                    barangay: "Asbang, Matanao".to_string(),
                    planned_activities: "Finalize meter seal log and return to Digos SBU office.".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                },
            ],
            amendment_logs: Vec::new(),
            cancellation_reason: None,
            created_at: "2026-11-10 09:00".to_string(),
            updated_at: "2026-11-11 11:00".to_string(),
        },
        FieldTravelSchedule {
            id: "SBU-TR-2026-0005".to_string(),
            travel_id: "SBU-TR-2026-0005".to_string(),
            coordinator_id: "PERS-002".to_string(),
            coordinator_username: "engr.delacruz".to_string(),
            coordinator_name: "Engr. Jerry Dela Cruz".to_string(),
            start_date: "2026-11-08".to_string(),
            end_date: "2026-11-09".to_string(),
            default_project_batch: "Window 2 - NPC".to_string(),
            transportation: "Motorcycle".to_string(),
            general_purpose: "Batch 2 Site Survey & Ground Mounting Audit".to_string(),
            general_remarks: "Verify structural mounting bolts on upland households.".to_string(),
            status: "Linked to Travel Allowance Request".to_string(),
            linked_allowance_request_id: Some("SBU-TA-2026-0003".to_string()),
            itinerary_items: vec![
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0005-1".to_string(),
                    travel_id: "SBU-TR-2026-0005".to_string(),
                    visit_date: "2026-11-08".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "17:00".to_string(),
                    project_batch: "Window 2 - NPC".to_string(),
                    barangay: "Tacub, Kiblawan".to_string(),
                    planned_activities: "Perform ground mounting torque checks and grounding resistance audit.".to_string(),
                    is_overnight: true,
                    remarks: "Overnight in Kiblawan Poblacion".to_string(),
                },
                FieldVisitItineraryItem {
                    itinerary_id: "ITN-0005-2".to_string(),
                    travel_id: "SBU-TR-2026-0005".to_string(),
                    visit_date: "2026-11-09".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "14:00".to_string(),
                    project_batch: "Window 2 - NPC".to_string(),
                    barangay: "Tacub, Kiblawan".to_string(),
                    planned_activities: "Replace corroded mounting clamps and collect household sign-offs.".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                },
            ],
            amendment_logs: Vec::new(),
            cancellation_reason: None,
            created_at: "2026-11-06 15:00".to_string(),
            updated_at: "2026-11-07 14:00".to_string(),
        },
    ];

    let mut travel_sequence_counters = HashMap::new();
    travel_sequence_counters.insert(2026, 5);

    let barangay_visits: Vec<BarangayVisit> = Vec::new();

    let mco_accounts = vec![
        McoAccount {
            id: "MCO-1001".to_string(),
            account_number: "DAS-SBU-00101".to_string(),
            full_name: "Juanito Dela Cruz".to_string(),
            barangay: "Brgy. Kapatagan".to_string(),
            municipality: "Digos City".to_string(),
            project_batch: "Batch 1".to_string(),
            project_name: "Solar Grid Phase 1".to_string(),
            system_type: "Mini-Grid 1kW Feed".to_string(),
            status: "Active".to_string(),
            monthly_due: 450.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-11-02".to_string(),
            agent_assigned: "Agent R. Villamor".to_string(),
        },
        McoAccount {
            id: "MCO-1002".to_string(),
            account_number: "DAS-SBU-00102".to_string(),
            full_name: "Maria Consolacion Santos".to_string(),
            barangay: "Brgy. Kapatagan".to_string(),
            municipality: "Digos City".to_string(),
            project_batch: "Batch 1".to_string(),
            project_name: "Solar Grid Phase 1".to_string(),
            system_type: "Mini-Grid 1kW Feed".to_string(),
            status: "Active".to_string(),
            monthly_due: 450.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-11-04".to_string(),
            agent_assigned: "Agent R. Villamor".to_string(),
        },
        McoAccount {
            id: "MCO-1003".to_string(),
            account_number: "DAS-SBU-00215".to_string(),
            full_name: "Diosdado Macaraeg".to_string(),
            barangay: "Brgy. Asbang".to_string(),
            municipality: "Matanao".to_string(),
            project_batch: "Batch 2".to_string(),
            project_name: "SHS Rollout Matanao".to_string(),
            system_type: "100W Solar Home System".to_string(),
            status: "Dormant".to_string(),
            monthly_due: 280.00,
            outstanding_balance: 840.00,
            last_payment_date: "2026-08-15".to_string(),
            agent_assigned: "Agent G. Fernandez".to_string(),
        },
        McoAccount {
            id: "MCO-1004".to_string(),
            account_number: "DAS-SBU-00216".to_string(),
            full_name: "Elena Bautista".to_string(),
            barangay: "Brgy. Asbang".to_string(),
            municipality: "Matanao".to_string(),
            project_batch: "Batch 2".to_string(),
            project_name: "SHS Rollout Matanao".to_string(),
            system_type: "100W Solar Home System".to_string(),
            status: "Dormant".to_string(),
            monthly_due: 280.00,
            outstanding_balance: 1120.00,
            last_payment_date: "2026-07-20".to_string(),
            agent_assigned: "Agent G. Fernandez".to_string(),
        },
        McoAccount {
            id: "MCO-1005".to_string(),
            account_number: "DAS-SBU-00301".to_string(),
            full_name: "Armando Quijano".to_string(),
            barangay: "Brgy. Union".to_string(),
            municipality: "Bansalan".to_string(),
            project_batch: "Batch 1".to_string(),
            project_name: "Bansalan Solar Off-Grid".to_string(),
            system_type: "Mini-Grid 500W Feed".to_string(),
            status: "Active".to_string(),
            monthly_due: 380.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-11-01".to_string(),
            agent_assigned: "Agent M. Tolentino".to_string(),
        },
        McoAccount {
            id: "MCO-1006".to_string(),
            account_number: "DAS-SBU-00405".to_string(),
            full_name: "Rolando Teves".to_string(),
            barangay: "Brgy. Bolton".to_string(),
            municipality: "Malalag".to_string(),
            project_batch: "Batch 2".to_string(),
            project_name: "Malalag Coastal Solar".to_string(),
            system_type: "100W Solar Home System".to_string(),
            status: "Active".to_string(),
            monthly_due: 280.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-10-28".to_string(),
            agent_assigned: "Agent D. Morales".to_string(),
        },
        McoAccount {
            id: "MCO-1007".to_string(),
            account_number: "DAS-SBU-00512".to_string(),
            full_name: "Corazon Villanueva".to_string(),
            barangay: "Brgy. Poblacion".to_string(),
            municipality: "Kiblawan".to_string(),
            project_batch: "Batch 3".to_string(),
            project_name: "Kiblawan Agri-Solar".to_string(),
            system_type: "Mini-Grid 1kW Feed".to_string(),
            status: "Active".to_string(),
            monthly_due: 420.00,
            outstanding_balance: 0.00,
            last_payment_date: "2026-11-03".to_string(),
            agent_assigned: "Agent P. Almonte".to_string(),
        },
        McoAccount {
            id: "MCO-1008".to_string(),
            account_number: "DAS-SBU-00220".to_string(),
            full_name: "Teodoro Magbanua".to_string(),
            barangay: "Brgy. Manga".to_string(),
            municipality: "Matanao".to_string(),
            project_batch: "Batch 2".to_string(),
            project_name: "SHS Rollout Matanao".to_string(),
            system_type: "50W Solar Home System".to_string(),
            status: "Dormant".to_string(),
            monthly_due: 200.00,
            outstanding_balance: 600.00,
            last_payment_date: "2026-08-05".to_string(),
            agent_assigned: "Agent G. Fernandez".to_string(),
        },
    ];

    let institutional_docs = vec![
        InstitutionalDoc {
            id: "DOC-001".to_string(),
            category: "NEA Approval".to_string(),
            title: "NEA Board Approval for SBU Microgrid Subsidy Program Phase 1 & 2".to_string(),
            reference_no: "NEA-RES-2024-089".to_string(),
            date: "2024-11-18".to_string(),
            summary: "Official endorsement and capital expenditure allocation from the National Electrification Administration for off-grid solar development.".to_string(),
            status: "Approved & Enacted".to_string(),
            download_url: Some("#".to_string()),
            source_label: None,
            source_report_id: None,
            venue: None,
            attendees: vec![],
            highlights: vec![],
            action_items: vec![],
        },
        InstitutionalDoc {
            id: "DOC-002".to_string(),
            category: "Board Resolution".to_string(),
            title: "DASURECO Board Resolution No. 45 - Creation of Solar Business Unit (SBU)".to_string(),
            reference_no: "BOD-RES-2024-045".to_string(),
            date: "2024-08-12".to_string(),
            summary: "Charter resolution establishing the Solar Business Unit as a specialized operational unit under Technical and ISD divisions.".to_string(),
            status: "Active Policy".to_string(),
            download_url: Some("#".to_string()),
            source_label: None,
            source_report_id: None,
            venue: None,
            attendees: vec![],
            highlights: vec![],
            action_items: vec![],
        },
        InstitutionalDoc {
            id: "DOC-003".to_string(),
            category: "Minutes".to_string(),
            title: "Minutes of the 3rd Quarter SBU Committee Review & Performance Assessment".to_string(),
            reference_no: "MOM-SBU-2026-Q3".to_string(),
            date: "2026-09-24".to_string(),
            summary: "Reviewed collection efficiency milestones, travel schedules, replacement battery procurement, and MCO community re-orientation.".to_string(),
            status: "Signed & Filed".to_string(),
            download_url: Some("#".to_string()),
            source_label: None,
            source_report_id: None,
            venue: Some("DASURECO Main Boardroom, Digos City".to_string()),
            attendees: vec![
                "Dir. Godofredo N. Guinocor".to_string(),
                "Engr. Jerry D. Alvarez, PEE".to_string(),
                "CPA Lorna S. Balanquit".to_string(),
            ],
            highlights: vec![
                "Reviewed Q3 collection efficiency milestones across Window 1 and Window 2 batches.".to_string(),
                "Approved replacement battery procurement schedule for off-grid SHS units.".to_string(),
            ],
            action_items: vec![
                "Coordinate MCO community re-orientation in Matanao and Kiblawan.".to_string(),
            ],
        },
        InstitutionalDoc {
            id: "DOC-004".to_string(),
            category: "Policy".to_string(),
            title: "Operating Manual & Standard Operating Procedures for Solar Home System (SHS) Maintenance".to_string(),
            reference_no: "SOP-SBU-TECH-01".to_string(),
            date: "2025-02-10".to_string(),
            summary: "Standardized protocols for incident reporting, travel dispatching, warranty handling, and battery disposal guidelines.".to_string(),
            status: "Effective".to_string(),
            download_url: Some("#".to_string()),
            source_label: None,
            source_report_id: None,
            venue: None,
            attendees: vec![],
            highlights: vec![],
            action_items: vec![],
        },
        InstitutionalDoc {
            id: "DOC-005".to_string(),
            category: "Highlight".to_string(),
            title: "100% Electrification Milestone Reached in Sitio Upper Asbang, Matanao".to_string(),
            reference_no: "HL-2026-04".to_string(),
            date: "2026-10-15".to_string(),
            summary: "120 off-grid indigenous households energized with solar microgrid, lowering kerosene reliance to zero.".to_string(),
            status: "Published".to_string(),
            download_url: Some("#".to_string()),
            source_label: None,
            source_report_id: None,
            venue: None,
            attendees: vec![],
            highlights: vec![],
            action_items: vec![],
        },
    ];

    let allowance_rate_config = AllowanceRateConfig {
        base_daily_rate: 950.0,
        overnight_multiplier: 1.5,
        via_gensan_multiplier: 1.2,
        location_multipliers: vec![
            LocationRateMultiplier {
                id: "LOC-01".to_string(),
                location_name: "Malita".to_string(),
                multiplier: 1.25,
                notes: "Coastal cluster extended transit".to_string(),
            },
            LocationRateMultiplier {
                id: "LOC-02".to_string(),
                location_name: "Don Marcelino".to_string(),
                multiplier: 1.30,
                notes: "Remote southern highland/coastal route".to_string(),
            },
            LocationRateMultiplier {
                id: "LOC-03".to_string(),
                location_name: "Jose Abad Santos".to_string(),
                multiplier: 1.35,
                notes: "Far southern district".to_string(),
            },
            LocationRateMultiplier {
                id: "LOC-04".to_string(),
                location_name: "Sarangani".to_string(),
                multiplier: 1.40,
                notes: "Island / maritime transit".to_string(),
            },
        ],
        updated_at: "2026-11-01 08:00".to_string(),
        updated_by: "DASURECO SBU Administrator".to_string(),
    };

    let sbu_tr_0003_snapshot = travel_schedules
        .iter()
        .find(|s| s.travel_id == "SBU-TR-2026-0003")
        .cloned();
    let sbu_tr_0004_snapshot = travel_schedules
        .iter()
        .find(|s| s.travel_id == "SBU-TR-2026-0004")
        .cloned();
    let sbu_tr_0005_snapshot = travel_schedules
        .iter()
        .find(|s| s.travel_id == "SBU-TR-2026-0005")
        .cloned();

    let travel_requests = vec![
        TravelAllowanceRequest {
            id: "SBU-TA-2026-0001".to_string(),
            ta_id: "SBU-TA-2026-0001".to_string(),
            travel_id: Some("SBU-TR-2026-0003".to_string()),
            coordinator_id: "PERS-001".to_string(),
            coordinator_username: "admin".to_string(),
            coordinator_name: "DASURECO SBU Administrator".to_string(),
            personnel: "DASURECO SBU Administrator".to_string(),
            destination: "Little Baguio, Malita; Demoloc, Malita; Pangaleon, Malita".to_string(),
            departure_date: "2026-11-17".to_string(),
            return_date: "2026-11-19".to_string(),
            purpose: "Executive Field Audit & Malita Coastal Cluster Monitoring".to_string(),
            project_batch: Some("NEA-PVM".to_string()),
            transportation: Some("Cooperative Pool Vehicle".to_string()),
            remarks: Some("Linked to approved field monitoring itinerary.".to_string()),
            via_gensan: false,
            route_details: "Digos Central Office -> Sulop -> Malalag -> Malita Coastal Cluster (Little Baguio, Demoloc, Pangaleon) -> Return".to_string(),
            other_travel_details: "Bring portable battery analyzer and spare seals.".to_string(),
            schedule_snapshot: sbu_tr_0003_snapshot,
            daily_allowances: vec![
                DailyAllowanceDetail {
                    id: "DA-2026-0001-1".to_string(),
                    ta_id: "SBU-TA-2026-0001".to_string(),
                    visit_date: "2026-11-17".to_string(),
                    barangays: vec!["Little Baguio, Malita".to_string()],
                    time_window: "8:00 AM–12:00 PM".to_string(),
                    is_overnight: false,
                    location_multiplier: 1.25,
                    policy_computed_amount: 1187.5,
                    requested_amount: 1187.5,
                    remarks: "".to_string(),
                },
                DailyAllowanceDetail {
                    id: "DA-2026-0001-2".to_string(),
                    ta_id: "SBU-TA-2026-0001".to_string(),
                    visit_date: "2026-11-18".to_string(),
                    barangays: vec!["Demoloc, Malita".to_string()],
                    time_window: "9:00 AM–4:30 PM".to_string(),
                    is_overnight: true,
                    location_multiplier: 1.25,
                    policy_computed_amount: 1781.25,
                    requested_amount: 1781.25,
                    remarks: "Overnight in Malita Poblacion".to_string(),
                },
                DailyAllowanceDetail {
                    id: "DA-2026-0001-3".to_string(),
                    ta_id: "SBU-TA-2026-0001".to_string(),
                    visit_date: "2026-11-19".to_string(),
                    barangays: vec!["Pangaleon, Malita".to_string()],
                    time_window: "8:00 AM–11:30 AM".to_string(),
                    is_overnight: false,
                    location_multiplier: 1.25,
                    policy_computed_amount: 1187.5,
                    requested_amount: 1187.5,
                    remarks: "".to_string(),
                },
            ],
            daily_allowance_total: 4156.25,
            incidental_fund: IncidentalFundRequest {
                has_incidental: true,
                purpose: "Emergency fuel reserve and barangay hall venue coordination".to_string(),
                requested_amount: 500.0,
                remarks: "Official receipts to be liquidated upon return.".to_string(),
            },
            grand_total: 4656.25,
            amount: 4656.25,
            status: "For Approval".to_string(),
            version: 1,
            approval_logs: vec![
                TravelApprovalLogEntry {
                    id: "ALOG-0001-1".to_string(),
                    ta_id: "SBU-TA-2026-0001".to_string(),
                    version: 1,
                    action: "Submitted".to_string(),
                    from_status: "New".to_string(),
                    to_status: "For Approval".to_string(),
                    actor_username: "admin".to_string(),
                    actor_name: "DASURECO SBU Administrator".to_string(),
                    remarks: "Submitted travel allowance request for Malita coastal cluster.".to_string(),
                    timestamp: "2026-11-13 10:15".to_string(),
                },
            ],
            created_by_id: "PERS-001".to_string(),
            created_by_username: "admin".to_string(),
            created_by_name: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-13 10:10".to_string(),
            updated_at: "2026-11-13 10:15".to_string(),
            submitted_at: Some("2026-11-13 10:15".to_string()),
            approved_at: None,
            approved_by: None,
            reviewed_by: None,
        },
        TravelAllowanceRequest {
            id: "SBU-TA-2026-0002".to_string(),
            ta_id: "SBU-TA-2026-0002".to_string(),
            travel_id: Some("SBU-TR-2026-0004".to_string()),
            coordinator_id: "PERS-003".to_string(),
            coordinator_username: "tech.santos".to_string(),
            coordinator_name: "Reynaldo Santos".to_string(),
            personnel: "Reynaldo Santos".to_string(),
            destination: "Asbang, Matanao".to_string(),
            departure_date: "2026-11-12".to_string(),
            return_date: "2026-11-13".to_string(),
            purpose: "Barangay Microgrid Visit & Meter Inspection".to_string(),
            project_batch: Some("Window 2 - Yamog".to_string()),
            transportation: Some("SBU Service Vehicle".to_string()),
            remarks: Some("Approved standard 2-day Matanao field allowance.".to_string()),
            via_gensan: false,
            route_details: "Digos SBU Office -> Bansalan -> Matanao -> Brgy. Asbang".to_string(),
            other_travel_details: "Standard meter seal kit onboard.".to_string(),
            schedule_snapshot: sbu_tr_0004_snapshot,
            daily_allowances: vec![
                DailyAllowanceDetail {
                    id: "DA-2026-0002-1".to_string(),
                    ta_id: "SBU-TA-2026-0002".to_string(),
                    visit_date: "2026-11-12".to_string(),
                    barangays: vec!["Asbang, Matanao".to_string()],
                    time_window: "8:00 AM–5:00 PM".to_string(),
                    is_overnight: true,
                    location_multiplier: 1.0,
                    policy_computed_amount: 1425.0,
                    requested_amount: 1425.0,
                    remarks: "".to_string(),
                },
                DailyAllowanceDetail {
                    id: "DA-2026-0002-2".to_string(),
                    ta_id: "SBU-TA-2026-0002".to_string(),
                    visit_date: "2026-11-13".to_string(),
                    barangays: vec!["Asbang, Matanao".to_string()],
                    time_window: "8:00 AM–1:00 PM".to_string(),
                    is_overnight: false,
                    location_multiplier: 1.0,
                    policy_computed_amount: 950.0,
                    requested_amount: 950.0,
                    remarks: "".to_string(),
                },
            ],
            daily_allowance_total: 2375.0,
            incidental_fund: IncidentalFundRequest::default(),
            grand_total: 2375.0,
            amount: 2375.0,
            status: "Approved".to_string(),
            version: 1,
            approval_logs: vec![
                TravelApprovalLogEntry {
                    id: "ALOG-0002-2".to_string(),
                    ta_id: "SBU-TA-2026-0002".to_string(),
                    version: 1,
                    action: "Approved".to_string(),
                    from_status: "For Approval".to_string(),
                    to_status: "Approved".to_string(),
                    actor_username: "admin".to_string(),
                    actor_name: "DASURECO SBU Administrator".to_string(),
                    remarks: "Verified against Yamog Window 2 inspection schedule.".to_string(),
                    timestamp: "2026-11-11 15:40".to_string(),
                },
                TravelApprovalLogEntry {
                    id: "ALOG-0002-1".to_string(),
                    ta_id: "SBU-TA-2026-0002".to_string(),
                    version: 1,
                    action: "Submitted".to_string(),
                    from_status: "New".to_string(),
                    to_status: "For Approval".to_string(),
                    actor_username: "tech.santos".to_string(),
                    actor_name: "Reynaldo Santos".to_string(),
                    remarks: "Submitted for approval.".to_string(),
                    timestamp: "2026-11-11 11:00".to_string(),
                },
            ],
            created_by_id: "PERS-003".to_string(),
            created_by_username: "tech.santos".to_string(),
            created_by_name: "Reynaldo Santos".to_string(),
            created_at: "2026-11-11 10:45".to_string(),
            updated_at: "2026-11-11 15:40".to_string(),
            submitted_at: Some("2026-11-11 11:00".to_string()),
            approved_at: Some("2026-11-11 15:40".to_string()),
            approved_by: Some("DASURECO SBU Administrator".to_string()),
            reviewed_by: Some("DASURECO SBU Administrator".to_string()),
        },
        TravelAllowanceRequest {
            id: "SBU-TA-2026-0003".to_string(),
            ta_id: "SBU-TA-2026-0003".to_string(),
            travel_id: Some("SBU-TR-2026-0005".to_string()),
            coordinator_id: "PERS-002".to_string(),
            coordinator_username: "engr.delacruz".to_string(),
            coordinator_name: "Engr. Jerry Dela Cruz".to_string(),
            personnel: "Engr. Jerry Dela Cruz".to_string(),
            destination: "Tacub, Kiblawan".to_string(),
            departure_date: "2026-11-08".to_string(),
            return_date: "2026-11-09".to_string(),
            purpose: "Batch 2 Site Survey & Ground Mounting Audit".to_string(),
            project_batch: Some("Window 2 - NPC".to_string()),
            transportation: Some("Motorcycle".to_string()),
            remarks: Some("Returned for clarification of incidental hardware receipt estimate.".to_string()),
            via_gensan: false,
            route_details: "Digos -> Sulop -> Kiblawan Poblacion -> Brgy. Tacub".to_string(),
            other_travel_details: "".to_string(),
            schedule_snapshot: sbu_tr_0005_snapshot,
            daily_allowances: vec![
                DailyAllowanceDetail {
                    id: "DA-2026-0003-1".to_string(),
                    ta_id: "SBU-TA-2026-0003".to_string(),
                    visit_date: "2026-11-08".to_string(),
                    barangays: vec!["Tacub, Kiblawan".to_string()],
                    time_window: "8:00 AM–5:00 PM".to_string(),
                    is_overnight: true,
                    location_multiplier: 1.0,
                    policy_computed_amount: 1425.0,
                    requested_amount: 1500.0,
                    remarks: "Includes mountain-grade fuel buffer".to_string(),
                },
                DailyAllowanceDetail {
                    id: "DA-2026-0003-2".to_string(),
                    ta_id: "SBU-TA-2026-0003".to_string(),
                    visit_date: "2026-11-09".to_string(),
                    barangays: vec!["Tacub, Kiblawan".to_string()],
                    time_window: "8:00 AM–2:00 PM".to_string(),
                    is_overnight: false,
                    location_multiplier: 1.0,
                    policy_computed_amount: 950.0,
                    requested_amount: 950.0,
                    remarks: "".to_string(),
                },
            ],
            daily_allowance_total: 2450.0,
            incidental_fund: IncidentalFundRequest {
                has_incidental: true,
                purpose: "Mounting bracket bolts & grounding clamps".to_string(),
                requested_amount: 750.0,
                remarks: "Please itemize bracket quantities before resubmitting.".to_string(),
            },
            grand_total: 3200.0,
            amount: 3200.0,
            status: "Returned for Revision".to_string(),
            version: 1,
            approval_logs: vec![
                TravelApprovalLogEntry {
                    id: "ALOG-0003-2".to_string(),
                    ta_id: "SBU-TA-2026-0003".to_string(),
                    version: 1,
                    action: "Returned for Revision".to_string(),
                    from_status: "For Approval".to_string(),
                    to_status: "Returned for Revision".to_string(),
                    actor_username: "admin".to_string(),
                    actor_name: "DASURECO SBU Administrator".to_string(),
                    remarks: "Please attach itemized count for mounting bracket bolts under incidental supporting details.".to_string(),
                    timestamp: "2026-11-07 16:20".to_string(),
                },
                TravelApprovalLogEntry {
                    id: "ALOG-0003-1".to_string(),
                    ta_id: "SBU-TA-2026-0003".to_string(),
                    version: 1,
                    action: "Submitted".to_string(),
                    from_status: "New".to_string(),
                    to_status: "For Approval".to_string(),
                    actor_username: "engr.delacruz".to_string(),
                    actor_name: "Engr. Jerry Dela Cruz".to_string(),
                    remarks: "Initial submission for Kiblawan survey.".to_string(),
                    timestamp: "2026-11-07 14:00".to_string(),
                },
            ],
            created_by_id: "PERS-002".to_string(),
            created_by_username: "engr.delacruz".to_string(),
            created_by_name: "Engr. Jerry Dela Cruz".to_string(),
            created_at: "2026-11-07 13:50".to_string(),
            updated_at: "2026-11-07 16:20".to_string(),
            submitted_at: Some("2026-11-07 14:00".to_string()),
            approved_at: None,
            approved_by: None,
            reviewed_by: Some("DASURECO SBU Administrator".to_string()),
        },
    ];

    let mut ta_sequence_counters = HashMap::new();
    ta_sequence_counters.insert(2026, 3);

    let personnel_types = vec![
        PersonnelType {
            id: "PT-01".to_string(),
            name: "DASURECO Field Coordinator".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-02".to_string(),
            name: "Lead Engineer".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-03".to_string(),
            name: "Lineman & Field Inspector".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-04".to_string(),
            name: "Solar Field Technician".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-05".to_string(),
            name: "MENBA Service Provider (Contractor Lead)".to_string(),
            category: "Contractor".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-06".to_string(),
            name: "Institutional / ISD Officer".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-07".to_string(),
            name: "Finance & Billing Officer".to_string(),
            category: "Internal".to_string(),
            is_system_default: true,
        },
        PersonnelType {
            id: "PT-08".to_string(),
            name: "System Administrator".to_string(),
            category: "Admin".to_string(),
            is_system_default: true,
        },
    ];

    // Unit tests retain synthetic fixtures; normal serving never inserts test accounts.
    #[cfg(test)]
    let personnel_accounts = development_accounts::accounts();
    #[cfg(not(test))]
    let personnel_accounts = Vec::new();

    let project_batches = vec![
        ProjectBatch {
            id: "PB-001".to_string(),
            name: "Window 1".to_string(),
            description: Some("Solar PV Mini-grid Electrification Phase 1".to_string()),
        },
        ProjectBatch {
            id: "PB-002".to_string(),
            name: "Window 2 - Yamog".to_string(),
            description: Some("Yamog Renewable Energy Off-Grid Rollout".to_string()),
        },
        ProjectBatch {
            id: "PB-003".to_string(),
            name: "Window 2 - NPC".to_string(),
            description: Some("National Power Corporation Partnership Allocation".to_string()),
        },
        ProjectBatch {
            id: "PB-004".to_string(),
            name: "NEA-PVM".to_string(),
            description: Some("National Electrification Administration Photovoltaic Mainstream".to_string()),
        },
    ];

    let barangays_list = seed_barangays::get_seed_barangays();

    let unit_movements = vec![
        UnitMovement {
            id: "UM-2026-001".to_string(),
            movement_number: "UM-00001".to_string(),
            date: "2026-11-12".to_string(),
            project_batch: "Window 1".to_string(),
            barangay: "Goma, Digos".to_string(),
            account_name: "Mateo Villanueva".to_string(),
            account_no: "MCO-2025-1042".to_string(),
            unit_serial_no: "SU-2026-8810".to_string(),
            pv_serial_no: "PV-2026-4410".to_string(),
            activity_type: "Installation".to_string(),
            previous_location: "DASURECO SBU Main Warehouse".to_string(),
            new_location: "Goma, Digos - Purok 3".to_string(),
            personnel: "Engr. Jerry Dela Cruz".to_string(),
            status: "Verified".to_string(),
            remarks: "Initial deployment completed and commissioned at household.".to_string(),
        },
        UnitMovement {
            id: "UM-2026-002".to_string(),
            movement_number: "UM-00002".to_string(),
            date: "2026-11-11".to_string(),
            project_batch: "Window 2 - Yamog".to_string(),
            barangay: "Asbang, Matanao".to_string(),
            account_name: "Elena Navarro".to_string(),
            account_no: "MCO-2025-1189".to_string(),
            unit_serial_no: "SU-2025-3204".to_string(),
            pv_serial_no: "PV-2025-1908".to_string(),
            activity_type: "Pull-Out".to_string(),
            previous_location: "Asbang, Matanao - Sitio Upper".to_string(),
            new_location: "DASURECO SBU Service Bay".to_string(),
            personnel: "Reynaldo Santos".to_string(),
            status: "Completed".to_string(),
            remarks: "Account disconnected due to prolonged dormancy; unit retrieved for inventory.".to_string(),
        },
        UnitMovement {
            id: "UM-2026-003".to_string(),
            movement_number: "UM-00003".to_string(),
            date: "2026-11-10".to_string(),
            project_batch: "Window 2 - NPC".to_string(),
            barangay: "Tacub, Kiblawan".to_string(),
            account_name: "Roberto Alcantara".to_string(),
            account_no: "MCO-2025-0874".to_string(),
            unit_serial_no: "SU-2026-9045".to_string(),
            pv_serial_no: "PV-2025-7721".to_string(),
            activity_type: "Replacement".to_string(),
            previous_location: "DASURECO Buffer Stockroom".to_string(),
            new_location: "Tacub, Kiblawan - Purok 2".to_string(),
            personnel: "Engr. Jerry Dela Cruz".to_string(),
            status: "Pending".to_string(),
            remarks: "Replaced faulted inverter box SU-2025-1120 under warranty.".to_string(),
        },
        UnitMovement {
            id: "UM-2026-004".to_string(),
            movement_number: "UM-00004".to_string(),
            date: "2026-11-09".to_string(),
            project_batch: "NEA-PVM".to_string(),
            barangay: "Pongpong, Sta. Maria".to_string(),
            account_name: "Clarissa Mendoza".to_string(),
            account_no: "MCO-2025-1450".to_string(),
            unit_serial_no: "SU-2026-6620".to_string(),
            pv_serial_no: "PV-2026-5501".to_string(),
            activity_type: "Transfer-In".to_string(),
            previous_location: "Malita Sub-Office Stockroom".to_string(),
            new_location: "Pongpong, Sta. Maria - Zone 4".to_string(),
            personnel: "Reynaldo Santos".to_string(),
            status: "Verified".to_string(),
            remarks: "Received unit transfer from Malita sub-office allocation.".to_string(),
        },
        UnitMovement {
            id: "UM-2026-005".to_string(),
            movement_number: "UM-00005".to_string(),
            date: "2026-11-08".to_string(),
            project_batch: "Window 1".to_string(),
            barangay: "Binaton, Digos".to_string(),
            account_name: "Danilo Bautista".to_string(),
            account_no: "MCO-2025-0522".to_string(),
            unit_serial_no: "SU-2025-4912".to_string(),
            pv_serial_no: "PV-2025-3318".to_string(),
            activity_type: "Transfer-Out".to_string(),
            previous_location: "Binaton, Digos - Purok 5".to_string(),
            new_location: "Matanao District Allocation".to_string(),
            personnel: "Engr. Jerry Dela Cruz".to_string(),
            status: "Completed".to_string(),
            remarks: "Transferred idle reserve set to Matanao district office.".to_string(),
        },
        UnitMovement {
            id: "UM-2026-006".to_string(),
            movement_number: "UM-00006".to_string(),
            date: "2026-11-07".to_string(),
            project_batch: "Window 2 - Yamog".to_string(),
            barangay: "Goma, Digos".to_string(),
            account_name: "Marites Soriano".to_string(),
            account_no: "MCO-2025-1315".to_string(),
            unit_serial_no: "SU-2025-7102".to_string(),
            pv_serial_no: "PV-2025-6091".to_string(),
            activity_type: "Relocation".to_string(),
            previous_location: "Goma, Digos - Purok 1".to_string(),
            new_location: "Goma, Digos - Purok 6".to_string(),
            personnel: "Reynaldo Santos".to_string(),
            status: "Pending".to_string(),
            remarks: "Customer moved residence within barangay; pole and PV array remounted.".to_string(),
        },
        UnitMovement {
            id: "UM-2026-007".to_string(),
            movement_number: "UM-00007".to_string(),
            date: "2026-11-06".to_string(),
            project_batch: "NEA-PVM".to_string(),
            barangay: "Little Baguio, Malita".to_string(),
            account_name: "Josefa Lim".to_string(),
            account_no: "MCO-2025-0991".to_string(),
            unit_serial_no: "SU-2025-8301".to_string(),
            pv_serial_no: "PV-2025-7104".to_string(),
            activity_type: "Repair and Reinstallation".to_string(),
            previous_location: "DASURECO SBU Repair Bench".to_string(),
            new_location: "Little Baguio, Malita - Sitio Centro".to_string(),
            personnel: "Eduardo Morales".to_string(),
            status: "Verified".to_string(),
            remarks: "Pulled out for MPPT board repair; tested 24h and reinstalled on site.".to_string(),
        },
    ];

    let monthly_reports: Vec<MonthlyReport> = Vec::new();

    let load_collections = vec![
        LoadCollectionRecord {
            id: "LC-00001".to_string(),
            ref_no: "LC-00001".to_string(),
            project_batch: "Window 1".to_string(),
            barangay: "Goma, Digos".to_string(),
            agent_code: "AGT-DIG-01".to_string(),
            date_paid: "2026-11-16".to_string(),
            si_number: "SI-2026-4410".to_string(),
            amount: 12500.0,
            particulars: "Load".to_string(),
            remarks: "Weekly prepaid solar meter load remittance for Purok 1-3.".to_string(),
            load_reference: "LD-REF-88401".to_string(),
            encoded_by: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-16 09:15".to_string(),
        },
        LoadCollectionRecord {
            id: "LC-00002".to_string(),
            ref_no: "LC-00002".to_string(),
            project_batch: "Window 2 - Yamog".to_string(),
            barangay: "Asbang, Matanao".to_string(),
            agent_code: "AGT-MAT-03".to_string(),
            date_paid: "2026-11-16".to_string(),
            si_number: "SI-2026-4411".to_string(),
            amount: 3600.0,
            particulars: "User Cards".to_string(),
            remarks: "Issued 12 RFID user top-up cards for newly energized households.".to_string(),
            load_reference: "UC-BATCH-116".to_string(),
            encoded_by: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-16 10:30".to_string(),
        },
        LoadCollectionRecord {
            id: "LC-00003".to_string(),
            ref_no: "LC-00003".to_string(),
            project_batch: "Window 2 - NPC".to_string(),
            barangay: "Tacub, Kiblawan".to_string(),
            agent_code: "AGT-KIB-02".to_string(),
            date_paid: "2026-11-15".to_string(),
            si_number: "SI-2026-4405".to_string(),
            amount: 8450.0,
            particulars: "Loan Payment".to_string(),
            remarks: "Monthly SHS unit amortization installment batch.".to_string(),
            load_reference: "LN-PAY-202611".to_string(),
            encoded_by: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-15 14:20".to_string(),
        },
        LoadCollectionRecord {
            id: "LC-00004".to_string(),
            ref_no: "LC-00004".to_string(),
            project_batch: "NEA-PVM".to_string(),
            barangay: "Pongpong, Sta. Maria".to_string(),
            agent_code: "AGT-STM-01".to_string(),
            date_paid: "2026-11-15".to_string(),
            si_number: "SI-2026-4402".to_string(),
            amount: 15200.0,
            particulars: "Load".to_string(),
            remarks: "Prepaid kWh token reload for Sta. Maria coastal cluster.".to_string(),
            load_reference: "LD-REF-88374".to_string(),
            encoded_by: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-15 11:05".to_string(),
        },
        LoadCollectionRecord {
            id: "LC-00005".to_string(),
            ref_no: "LC-00005".to_string(),
            project_batch: "Window 1".to_string(),
            barangay: "Binaton, Digos".to_string(),
            agent_code: "AGT-DIG-02".to_string(),
            date_paid: "2026-11-14".to_string(),
            si_number: "SI-2026-4396".to_string(),
            amount: 1850.0,
            particulars: "Others".to_string(),
            remarks: "Reconnection processing & meter seal replacement fee.".to_string(),
            load_reference: "OTH-FEE-4396".to_string(),
            encoded_by: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-14 16:40".to_string(),
        },
        LoadCollectionRecord {
            id: "LC-00006".to_string(),
            ref_no: "LC-00006".to_string(),
            project_batch: "NEA-PVM".to_string(),
            barangay: "Little Baguio, Malita".to_string(),
            agent_code: "AGT-MAL-04".to_string(),
            date_paid: "2026-11-13".to_string(),
            si_number: "SI-2026-4389".to_string(),
            amount: 9750.0,
            particulars: "Load".to_string(),
            remarks: "Daily load center cash collection deposited via Malita sub-office.".to_string(),
            load_reference: "LD-REF-88319".to_string(),
            encoded_by: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-13 15:10".to_string(),
        },
        LoadCollectionRecord {
            id: "LC-00007".to_string(),
            ref_no: "LC-00007".to_string(),
            project_batch: "Window 2 - Yamog".to_string(),
            barangay: "Asbang, Matanao".to_string(),
            agent_code: "AGT-MAT-03".to_string(),
            date_paid: "2026-11-12".to_string(),
            si_number: "SI-2026-4381".to_string(),
            amount: 6400.0,
            particulars: "Loan Payment".to_string(),
            remarks: "Installment collection for Sitio Upper Matanao accounts.".to_string(),
            load_reference: "LN-PAY-202610".to_string(),
            encoded_by: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-12 13:45".to_string(),
        },
        LoadCollectionRecord {
            id: "LC-00008".to_string(),
            ref_no: "LC-00008".to_string(),
            project_batch: "Window 1".to_string(),
            barangay: "Goma, Digos".to_string(),
            agent_code: "AGT-DIG-01".to_string(),
            date_paid: "2026-11-10".to_string(),
            si_number: "SI-2026-4372".to_string(),
            amount: 2400.0,
            particulars: "User Cards".to_string(),
            remarks: "Replacement RFID cards for 8 Goma MCOs.".to_string(),
            load_reference: "UC-BATCH-110".to_string(),
            encoded_by: "DASURECO SBU Administrator".to_string(),
            created_at: "2026-11-10 11:25".to_string(),
        },
    ];

    AppState {
        projects,
        projects_store_path: None,
        service_memos,
        service_memos_store_path: None,
        travel_schedules,
        travel_sequence_counters,
        ta_sequence_counters,
        allowance_rate_config,
        travel_store_path: None,
        barangay_visits,
        barangay_visits_store_path: None,
        mco_accounts,
        mco_accounts_store_path: None,
        institutional_docs,
        institutional_pdfs: Vec::new(),
        institutional_pdfs_store_path: None,
        institutional_pdf_storage_dir: None,
        travel_requests,
        personnel_accounts,
        personnel_store_path: None,
        rate_limiter: AuthRateLimiter::default(),
        personnel_types,
        personnel_types_store_path: None,
        project_batches,
        project_batches_store_path: None,
        barangays_list,
        barangays_store_path: None,
        unit_movements,
        unit_movements_store_path: None,
        monthly_reports,
        monthly_reports_store_path: None,
        load_collections,
        load_collections_store_path: None,
        deliverables: Vec::new(),
        deliverable_sequence_counters: HashMap::new(),
        deliverables_store_path: None,
        assigned_tasks: Vec::new(),
        assigned_task_sequence_counters: HashMap::new(),
        assigned_tasks_store_path: None,
        account_status_snapshots: HashMap::new(),
        account_status_store_path: None,
        db_pool: None,
    }
}

// ==========================================
// Handlers
// ==========================================

async fn health_check() -> impl IntoResponse {
    Json(serde_json::json!({
        "status": "online",
        "engine": "Rust Axum 0.8 / Tokio",
        "system": "DASURECO SBU Operations & Monitoring Engine",
        "version": "1.0.0"
    }))
}

fn actor_has_subtab(actor: &PersonnelAccount, subtab_id: &str) -> bool {
    actor.is_admin || actor.allowed_subtabs.iter().any(|s| s == subtab_id)
}

fn actor_has_any_subtab(actor: &PersonnelAccount, subtab_ids: &[&str]) -> bool {
    actor.is_admin
        || subtab_ids
            .iter()
            .any(|req| actor.allowed_subtabs.iter().any(|s| s == req))
}

fn format_period_short_label(period: &str) -> String {
    const MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let trimmed = period.trim();
    if trimmed.len() == 7 && trimmed.as_bytes()[4] == b'-' {
        if let (Ok(yr), Ok(mo)) = (trimmed[0..4].parse::<i32>(), trimmed[5..7].parse::<usize>()) {
            if (1..=12).contains(&mo) {
                return format!("{} {}", MONTHS[mo - 1], yr);
            }
        }
    }
    trimmed.to_string()
}

fn days_in_month_ymd(year: i32, month: u32) -> u32 {
    use chrono::NaiveDate;
    let (next_y, next_m) = if month == 12 { (year + 1, 1) } else { (year, month + 1) };
    NaiveDate::from_ymd_opt(next_y, next_m, 1)
        .and_then(|d| d.pred_opt())
        .map(|d| chrono::Datelike::day(&d))
        .unwrap_or(28)
}

fn last_weekday_of_month(year: i32, month: u32, target_sun0: u8) -> Option<chrono::NaiveDate> {
    use chrono::{Datelike, NaiveDate};
    let last_day = days_in_month_ymd(year, month);
    let end = NaiveDate::from_ymd_opt(year, month, last_day)?;
    let end_sun0 = end.weekday().num_days_from_sunday() as u8;
    let diff = (end_sun0 + 7 - target_sun0) % 7;
    end.checked_sub_days(chrono::Days::new(u64::from(diff)))
}

fn normalize_month_period(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Some((yr_part, mo_part)) = trimmed.split_once('-') {
        if let (Ok(yr), Ok(mo)) = (yr_part.trim().parse::<i32>(), mo_part.trim().get(0..2).unwrap_or(mo_part.trim()).parse::<u32>()) {
            if (1900..=2100).contains(&yr) && (1..=12).contains(&mo) {
                return Some(format!("{:04}-{:02}", yr, mo));
            }
        }
    }
    parse_flexible_naive_date(trimmed).map(|d| d.format("%Y-%m").to_string())
}

fn format_day_short_label(date: chrono::NaiveDate) -> String {
    date.format("%b %d").to_string()
}

fn canonical_load_particulars(raw: &str) -> &'static str {
    let trimmed = raw.trim().to_ascii_lowercase();
    if trimmed == "load" {
        "Load"
    } else if trimmed == "user cards" || trimmed == "user card" {
        "User Cards"
    } else if trimmed == "loan payment" || trimmed == "loan payments" {
        "Loan Payment"
    } else {
        "Others"
    }
}

fn build_executive_financial(
    app: &AppState,
    actor: &PersonnelAccount,
    today: chrono::NaiveDate,
) -> Option<ExecutiveFinancialSummary> {
    let has_reports_access = actor_has_subtab(actor, "fin-reports");
    let has_load_access = actor_has_subtab(actor, "fin-load-collection");
    if !has_reports_access && !has_load_access {
        return None;
    }

    let mut summary = ExecutiveFinancialSummary {
        has_reports_access,
        has_load_access,
        ..Default::default()
    };

    if has_reports_access {
        let mut by_period: std::collections::BTreeMap<String, &MonthlyReport> =
            std::collections::BTreeMap::new();
        for rep in &app.monthly_reports {
            let Some(period_key) = normalize_month_period(&rep.period) else {
                continue;
            };
            by_period
                .entry(period_key)
                .and_modify(|existing| {
                    if rep.version >= existing.version {
                        *existing = rep;
                    }
                })
                .or_insert(rep);
        }

        summary.reports_count = by_period.len();
        if let Some((latest_period_key, latest)) = by_period.iter().next_back() {
            let validation = validate_monthly_report(latest);
            let latest_expenses = latest.performance.total_operating_expenses.actual
                + latest.performance.total_gen_admin_expenses.actual;
            let ytd_expenses = latest.performance.total_operating_expenses.to_date
                + latest.performance.total_gen_admin_expenses.to_date;

            summary.latest_period = Some(latest_period_key.clone());
            summary.latest_label = Some(if latest.label.trim().is_empty() {
                format_period_short_label(latest_period_key)
            } else {
                latest.label.clone()
            });
            summary.latest_revenues_actual = latest.performance.total_revenues.actual;
            summary.latest_expenses_actual = latest_expenses;
            summary.latest_net_surplus_actual = latest.performance.net_margin.actual;
            summary.ytd_revenues = latest.performance.total_revenues.to_date;
            summary.ytd_expenses = ytd_expenses;
            summary.ytd_net_surplus = latest.performance.net_margin.to_date;
            summary.reconciled = Some(validation.all_passed);
            summary.gl_account_count = latest.subsidiary_ledgers.len();
        }

        // Chart 1 strictly holds monthly_reports_store.json periods (no load-collection-only months)
        let mut ordered_reports: Vec<ExecutiveFinancialSeriesPoint> = by_period
            .into_iter()
            .map(|(period, rep)| {
                let expenses = rep.performance.total_operating_expenses.actual
                    + rep.performance.total_gen_admin_expenses.actual;
                ExecutiveFinancialSeriesPoint {
                    label: format_period_short_label(&period),
                    period,
                    revenues: rep.performance.total_revenues.actual,
                    expenses,
                    net_surplus: rep.performance.net_margin.actual,
                }
            })
            .collect();
        ordered_reports.sort_by(|a, b| a.period.cmp(&b.period));
        let total_reports = ordered_reports.len();
        summary.monthly_series = ordered_reports
            .into_iter()
            .skip(total_reports.saturating_sub(12))
            .collect();
    }

    if has_load_access {
        const CATEGORY_ORDER: [&str; 4] = ["Load", "User Cards", "Loan Payment", "Others"];
        let cur_month = today.format("%Y-%m").to_string();
        let cur_year = today.format("%Y").to_string();

        let mut total_amount = 0.0_f64;
        let mut total_count = 0_u32;
        let mut mtd_amount = 0.0_f64;
        let mut mtd_count = 0_u32;
        let mut ytd_amount = 0.0_f64;
        let mut cat_totals: HashMap<&'static str, (f64, u32)> = HashMap::new();
        let mut by_month: std::collections::BTreeMap<String, (f64, u32)> =
            std::collections::BTreeMap::new();
        let mut by_day: std::collections::BTreeMap<chrono::NaiveDate, (f64, u32)> =
            std::collections::BTreeMap::new();

        for rec in &app.load_collections {
            total_amount += rec.amount;
            total_count += 1;

            let cat = canonical_load_particulars(&rec.particulars);
            let cat_entry = cat_totals.entry(cat).or_insert((0.0, 0));
            cat_entry.0 += rec.amount;
            cat_entry.1 += 1;

            if let Some(date_naive) = parse_flexible_naive_date(&rec.date_paid) {
                let date_iso = date_naive.format("%Y-%m-%d").to_string();
                let month_key = date_naive.format("%Y-%m").to_string();
                if month_key == cur_month {
                    mtd_amount += rec.amount;
                    mtd_count += 1;
                }
                if date_iso.starts_with(&cur_year) {
                    ytd_amount += rec.amount;
                }
                let mo_entry = by_month.entry(month_key).or_insert((0.0, 0));
                mo_entry.0 += rec.amount;
                mo_entry.1 += 1;

                let day_entry = by_day.entry(date_naive).or_insert((0.0, 0));
                day_entry.0 += rec.amount;
                day_entry.1 += 1;
            }
        }

        summary.mtd_load_collection = mtd_amount;
        summary.mtd_load_count = mtd_count;
        summary.ytd_load_collection = ytd_amount;

        let categories: Vec<ExecutiveLoadCategoryBreakdown> = CATEGORY_ORDER
            .iter()
            .map(|&cat| {
                let (amt, cnt) = cat_totals.get(cat).copied().unwrap_or((0.0, 0));
                let share_pct = if total_amount > 0.0 {
                    ((amt / total_amount) * 1000.0).round() / 10.0
                } else {
                    0.0
                };
                ExecutiveLoadCategoryBreakdown {
                    category: cat.to_string(),
                    amount: amt,
                    count: cnt,
                    share_pct,
                }
            })
            .collect();

        let (trend_granularity, trend_points) = if by_month.len() >= 2 {
            let pts: Vec<ExecutiveLoadTrendPoint> = by_month
                .into_iter()
                .map(|(period, (amount, count))| ExecutiveLoadTrendPoint {
                    label: format_period_short_label(&period),
                    key: period,
                    amount,
                    count,
                })
                .collect();
            let skip_n = pts.len().saturating_sub(12);
            ("month".to_string(), pts.into_iter().skip(skip_n).collect())
        } else {
            let pts: Vec<ExecutiveLoadTrendPoint> = by_day
                .into_iter()
                .map(|(date_naive, (amount, count))| ExecutiveLoadTrendPoint {
                    key: date_naive.format("%Y-%m-%d").to_string(),
                    label: format_day_short_label(date_naive),
                    amount,
                    count,
                })
                .collect();
            let skip_n = pts.len().saturating_sub(14);
            ("day".to_string(), pts.into_iter().skip(skip_n).collect())
        };

        summary.load_remittance = Some(ExecutiveLoadRemittanceSummary {
            total_amount,
            total_count,
            mtd_amount,
            mtd_count,
            ytd_amount,
            trend_granularity,
            categories,
            trend_points,
        });
    }

    Some(summary)
}

fn build_executive_technical(
    app: &AppState,
    actor: &PersonnelAccount,
    today: chrono::NaiveDate,
) -> Option<ExecutiveTechnicalSummary> {
    let can_memos = actor_has_any_subtab(actor, &["tech-alerts", "tech-memos"]);
    let can_movements = actor_has_any_subtab(actor, &["tech-alerts", "tech-movements"]);
    let can_tagging = actor_has_any_subtab(actor, &["tech-alerts", "tech-tagging"]);
    let can_barangay = actor_has_any_subtab(actor, &["tech-alerts", "tech-barangay"]);

    if !can_memos && !can_movements && !can_tagging && !can_barangay {
        return None;
    }

    let tech = build_technical_summary(app, today);

    let memos = if can_memos {
        let total = tech.memo_summary.unattended
            + tech.memo_summary.in_progress
            + tech.memo_summary.attended
            + tech.memo_summary.paid;
        let closed = tech.memo_summary.attended + tech.memo_summary.paid;
        let resolution_rate_pct = if total > 0 {
            ((closed as f64 / total as f64) * 1000.0).round() / 10.0
        } else {
            0.0
        };
        Some(ExecutiveMemosSummary {
            total,
            unattended: tech.memo_summary.unattended,
            in_progress: tech.memo_summary.in_progress,
            attended: tech.memo_summary.attended,
            paid: tech.memo_summary.paid,
            closed,
            resolution_rate_pct,
            oldest_unattended_days: tech.memo_summary.oldest_unattended_days,
            findings: tech.memo_summary.findings,
        })
    } else {
        None
    };

    let movements = if can_movements {
        Some(ExecutiveMovementsSummary {
            total: tech.unit_movements.total_count,
            pending: tech.unit_movements.pending_count,
            completed: tech.unit_movements.completed_count,
            verified: tech.unit_movements.verified_count,
        })
    } else {
        None
    };

    let mco_snapshot = if can_tagging {
        let periods = sorted_account_status_periods(&app.account_status_snapshots);
        let latest_snap = periods
            .last()
            .and_then(|p| app.account_status_snapshots.get(p));
        let metas = build_barangay_lookup_meta(&app.barangays_list);
        let (bgy_dormant, bgy_expired, bgy_active) =
            compute_barangay_snapshot_status_counts(latest_snap, app.barangays_list.len(), &metas);

        let mut dormant_items: Vec<ExecutiveBarangayDormantItem> = app
            .barangays_list
            .iter()
            .enumerate()
            .filter(|(idx, _)| bgy_dormant[*idx] > 0 || bgy_expired[*idx] > 0)
            .map(|(idx, b)| ExecutiveBarangayDormantItem {
                barangay: b.name.clone(),
                municipality: b
                    .municipality
                    .clone()
                    .unwrap_or_else(|| "Davao del Sur / Occidental".to_string()),
                dormant_count: bgy_dormant[idx],
                expired_count: bgy_expired[idx],
                active_count: bgy_active[idx],
            })
            .collect();
        dormant_items.sort_by(|a, b| {
            b.dormant_count
                .cmp(&a.dormant_count)
                .then_with(|| b.expired_count.cmp(&a.expired_count))
                .then_with(|| a.barangay.cmp(&b.barangay))
        });
        dormant_items.truncate(5);

        let active_rate_pct = if tech.account_snapshot.total > 0 {
            ((tech.account_snapshot.active as f64 / tech.account_snapshot.total as f64) * 1000.0)
                .round()
                / 10.0
        } else {
            0.0
        };

        Some(ExecutiveMcoSummary {
            has_snapshot: tech.account_snapshot.has_snapshot,
            latest_period: tech.account_snapshot.latest_period,
            active: tech.account_snapshot.active,
            expired: tech.account_snapshot.expired,
            dormant: tech.account_snapshot.dormant,
            never_loaded: tech.account_snapshot.never_loaded,
            total: tech.account_snapshot.total,
            active_rate_pct,
            dormant_mom_delta: tech.account_snapshot.dormant_mom_delta,
            top_dormant_barangays: dormant_items,
        })
    } else {
        None
    };

    let barangay_coverage = if can_barangay {
        let cov = tech.barangay_coverage;
        let coverage_pct = if cov.total_registered > 0 {
            ((cov.visited_this_quarter as f64 / cov.total_registered as f64) * 1000.0).round()
                / 10.0
        } else {
            0.0
        };
        let unvisited_sample = cov
            .unvisited_barangays
            .into_iter()
            .take(5)
            .map(|b| b.barangay)
            .collect();
        Some(ExecutiveBarangayCoverageSummary {
            current_year: cov.current_year,
            current_quarter: cov.current_quarter,
            total_registered: cov.total_registered,
            visited_this_quarter: cov.visited_this_quarter,
            unvisited_count: cov.unvisited_count,
            coverage_pct,
            unvisited_sample,
        })
    } else {
        None
    };

    Some(ExecutiveTechnicalSummary {
        memos,
        movements,
        mco_snapshot,
        barangay_coverage,
    })
}

fn build_executive_approvals(
    app: &AppState,
    actor: &PersonnelAccount,
    today: chrono::NaiveDate,
) -> Option<ExecutiveApprovalsSummary> {
    let is_org_wide = actor.is_admin || can_approve_ta(actor);
    let can_req = is_org_wide || actor_has_subtab(actor, "req-travel-allowance");
    if !can_req {
        return None;
    }

    let cur_month = today.format("%Y-%m").to_string();
    let mut summary = ExecutiveApprovalsSummary {
        is_org_wide,
        ..Default::default()
    };

    for req in &app.travel_requests {
        // Strict privacy rule: never include coordinator private Drafts or individual remarks
        if req.status.eq_ignore_ascii_case("Draft") {
            continue;
        }
        if !is_org_wide && !is_self_request_actor(actor, req) {
            continue;
        }

        if req.status == "For Approval" || req.status == "Resubmitted" {
            summary.pending_count += 1;
            let amt = if req.grand_total > 0.0 {
                req.grand_total
            } else {
                req.amount
            };
            summary.pending_total_amount += amt;
        } else if req.status == "Approved" {
            summary.approved_unpaid_count += 1;
        } else if req.status == "Disbursed"
            && (req.updated_at.starts_with(&cur_month)
                || req.departure_date.starts_with(&cur_month))
        {
            summary.disbursed_mtd_count += 1;
        }
    }

    Some(summary)
}

fn parse_flexible_naive_date(raw: &str) -> Option<chrono::NaiveDate> {
    if let Some(d) = parse_iso_naive_date(raw) {
        return Some(d);
    }
    let trimmed = raw.trim();
    let date_token = trimmed.split_whitespace().next().unwrap_or(trimmed);
    chrono::NaiveDate::parse_from_str(date_token, "%m/%d/%Y")
        .or_else(|_| chrono::NaiveDate::parse_from_str(date_token, "%Y/%m/%d"))
        .ok()
}

fn date_list_contains(dates: &[String], target: chrono::NaiveDate, target_ymd: &str) -> bool {
    dates.iter().any(|raw| {
        raw.trim() == target_ymd
            || parse_flexible_naive_date(raw)
                .map(|parsed| parsed == target)
                .unwrap_or(false)
    })
}

fn build_executive_schedule(
    deliverables: &[DeliverableEvent],
    today: chrono::NaiveDate,
) -> ExecutiveScheduleSummary {
    use chrono::Datelike;

    let horizon_end = today + chrono::Duration::days(14);
    let mut occurrences: Vec<ExecutiveScheduleItem> = Vec::new();

    for ev in deliverables {
        let Some(start) = parse_flexible_naive_date(&ev.start_date) else {
            continue;
        };
        let freq = ev.recurrence.frequency.trim();
        let is_recurring = !freq.is_empty() && freq != "none";

        let push_if_valid = |occ_date: chrono::NaiveDate, out: &mut Vec<ExecutiveScheduleItem>| {
            if occ_date < today || occ_date > horizon_end {
                return;
            }
            let ymd = occ_date.format("%Y-%m-%d").to_string();
            if date_list_contains(&ev.excluded_dates, occ_date, &ymd) {
                return;
            }
            let is_completed = ev.status == "Completed"
                || (is_recurring && date_list_contains(&ev.completed_dates, occ_date, &ymd));
            let status = if is_completed {
                "Completed".to_string()
            } else if ev.status == "In Progress" {
                "In Progress".to_string()
            } else {
                "Pending".to_string()
            };
            out.push(ExecutiveScheduleItem {
                id: ev.id.clone(),
                title: ev.title.clone(),
                category: ev.category.clone(),
                color: ev.color.clone(),
                date: ymd,
                is_all_day: ev.is_all_day,
                start_time: ev.start_time.clone(),
                end_time: ev.end_time.clone(),
                status,
            });
        };

        if !is_recurring {
            let end = parse_flexible_naive_date(&ev.end_date)
                .filter(|d| *d >= start)
                .unwrap_or(start);
            if end < today || start > horizon_end {
                continue;
            }
            let mut cur = start.max(today);
            let stop = end.min(horizon_end);
            let mut guard = 0;
            while cur <= stop && guard < 30 {
                push_if_valid(cur, &mut occurrences);
                let Some(next) = cur.checked_add_days(chrono::Days::new(1)) else {
                    break;
                };
                cur = next;
                guard += 1;
            }
            continue;
        }

        let interval = ev.recurrence.interval.max(1) as i64;
        let max_end = if ev.recurrence.end_type == "on_date" {
            ev.recurrence
                .end_date
                .as_deref()
                .and_then(parse_flexible_naive_date)
                .map(|d| d.min(horizon_end))
                .unwrap_or(horizon_end)
        } else {
            horizon_end
        };
        if max_end < start || today > max_end {
            continue;
        }
        let max_count = if ev.recurrence.end_type == "after_count" {
            ev.recurrence.count.filter(|&c| c > 0).unwrap_or(u32::MAX)
        } else {
            u32::MAX
        };

        match freq {
            "daily" => {
                let mut cur = start;
                let mut count = 0u32;
                let mut guard = 0;
                while cur <= max_end && count < max_count && guard < 2000 {
                    push_if_valid(cur, &mut occurrences);
                    count += 1;
                    let Some(next) = cur.checked_add_days(chrono::Days::new(interval as u64)) else {
                        break;
                    };
                    cur = next;
                    guard += 1;
                }
            }
            "weekly" | "custom" => {
                let start_wd = start.weekday().num_days_from_sunday() as u8;
                let mut target_days = if ev.recurrence.days_of_week.is_empty() {
                    vec![start_wd]
                } else {
                    ev.recurrence.days_of_week.clone()
                };
                target_days.sort_unstable();
                target_days.dedup();
                let week_sunday = start - chrono::Duration::days(i64::from(start_wd));
                let mut week_idx = 0i64;
                let mut count = 0u32;
                let mut guard = 0;
                while count < max_count && guard < 520 {
                    let week_start = week_sunday + chrono::Duration::days(week_idx * interval * 7);
                    if week_start > max_end {
                        break;
                    }
                    for &wd in &target_days {
                        let candidate = week_start + chrono::Duration::days(i64::from(wd));
                        if candidate < start {
                            continue;
                        }
                        if candidate > max_end || count >= max_count {
                            break;
                        }
                        push_if_valid(candidate, &mut occurrences);
                        count += 1;
                    }
                    week_idx += 1;
                    guard += 1;
                }
            }
            "monthly_day" => {
                let mut offset = 0i32;
                let mut count = 0u32;
                let mut guard = 0;
                let start_day = start.day();
                while count < max_count && guard < 240 {
                    let total_months = (start.year() * 12 + (start.month0() as i32)) + offset;
                    let y = total_months.div_euclid(12);
                    let m = (total_months.rem_euclid(12) as u32) + 1;
                    let clamped_day = start_day.min(days_in_month_ymd(y, m));
                    if let Some(candidate) = chrono::NaiveDate::from_ymd_opt(y, m, clamped_day) {
                        if candidate > max_end {
                            break;
                        }
                        if candidate >= start {
                            push_if_valid(candidate, &mut occurrences);
                            count += 1;
                        }
                    }
                    offset += interval as i32;
                    guard += 1;
                }
            }
            "monthly_last_weekday" => {
                let mut offset = 0i32;
                let mut count = 0u32;
                let mut guard = 0;
                let target_wd = start.weekday().num_days_from_sunday() as u8;
                while count < max_count && guard < 240 {
                    let total_months = (start.year() * 12 + (start.month0() as i32)) + offset;
                    let y = total_months.div_euclid(12);
                    let m = (total_months.rem_euclid(12) as u32) + 1;
                    if let Some(candidate) = last_weekday_of_month(y, m, target_wd) {
                        if candidate > max_end {
                            break;
                        }
                        if candidate >= start {
                            push_if_valid(candidate, &mut occurrences);
                            count += 1;
                        }
                    }
                    offset += interval as i32;
                    guard += 1;
                }
            }
            "yearly" => {
                let mut offset = 0i32;
                let mut count = 0u32;
                let mut guard = 0;
                while count < max_count && guard < 50 {
                    let y = start.year() + offset;
                    let m = start.month();
                    let clamped_day = start.day().min(days_in_month_ymd(y, m));
                    if let Some(candidate) = chrono::NaiveDate::from_ymd_opt(y, m, clamped_day) {
                        if candidate > max_end {
                            break;
                        }
                        if candidate >= start {
                            push_if_valid(candidate, &mut occurrences);
                            count += 1;
                        }
                    }
                    offset += interval as i32;
                    guard += 1;
                }
            }
            _ => {}
        }
    }

    occurrences.sort_by(|a, b| {
        a.date
            .cmp(&b.date)
            .then_with(|| b.is_all_day.cmp(&a.is_all_day))
            .then_with(|| a.start_time.cmp(&b.start_time))
            .then_with(|| a.id.cmp(&b.id))
    });

    let upcoming_14d_count = occurrences.len() as u32;
    let pending_14d_count = occurrences
        .iter()
        .filter(|o| o.status != "Completed")
        .count() as u32;
    occurrences.truncate(8);

    ExecutiveScheduleSummary {
        upcoming_14d_count,
        pending_14d_count,
        window_start: today.format("%Y-%m-%d").to_string(),
        window_end: horizon_end.format("%Y-%m-%d").to_string(),
        upcoming_events: occurrences,
    }
}

fn build_executive_institutional(
    app: &AppState,
    actor: &PersonnelAccount,
) -> Option<ExecutiveInstitutionalSummary> {
    const CATEGORIES: [(&str, &str, &str); 5] = [
        ("highlights", "Highlights & Milestones", "inst-highlights"),
        ("minutes", "Minutes of the Meeting", "inst-minutes"),
        ("policies", "Policies & Manuals", "inst-policies"),
        ("resolutions", "Board Resolutions", "inst-resolutions"),
        ("nea", "NEA Approvals", "inst-nea"),
    ];

    let permitted: Vec<(&str, &str, &str)> = CATEGORIES
        .iter()
        .copied()
        .filter(|(_, _, subtab)| actor_has_subtab(actor, subtab))
        .collect();

    if permitted.is_empty() {
        return None;
    }

    let mut category_counts: Vec<ExecutiveInstitutionalCategoryCount> = Vec::new();
    let mut visible_docs: Vec<(&InstitutionalPdfDocument, &str, &str)> = Vec::new();
    let mut total_docs = 0u32;

    for (cat_key, label, subtab) in permitted {
        let mut count = 0u32;
        for doc in &app.institutional_pdfs {
            if doc.category.eq_ignore_ascii_case(cat_key) {
                count += 1;
                visible_docs.push((doc, label, subtab));
            }
        }
        total_docs += count;
        category_counts.push(ExecutiveInstitutionalCategoryCount {
            category: cat_key.to_string(),
            label: label.to_string(),
            subtab: subtab.to_string(),
            count,
        });
    }

    visible_docs.sort_by(|a, b| {
        b.0.date_issued
            .cmp(&a.0.date_issued)
            .then_with(|| b.0.uploaded_at.cmp(&a.0.uploaded_at))
    });

    let recent_pdfs = visible_docs
        .into_iter()
        .take(6)
        .map(|(doc, label, subtab)| ExecutiveInstitutionalPdfItem {
            id: doc.id.clone(),
            category: doc.category.clone(),
            category_label: label.to_string(),
            subtab: subtab.to_string(),
            title: doc.title.clone(),
            date_issued: doc.date_issued.clone(),
        })
        .collect();

    Some(ExecutiveInstitutionalSummary {
        total_docs,
        category_counts,
        recent_pdfs,
    })
}

fn build_executive_personnel(app: &AppState) -> ExecutivePersonnelSummary {
    let active_count = app
        .personnel_accounts
        .iter()
        .filter(|p| p.is_active)
        .count() as u32;
    let total_count = app.personnel_accounts.len() as u32;
    ExecutivePersonnelSummary {
        active_count,
        total_count,
    }
}

fn build_executive_summary(
    app: &AppState,
    actor: &PersonnelAccount,
    today: chrono::NaiveDate,
) -> ExecutiveSummary {
    ExecutiveSummary {
        synced_at: chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
        financial: build_executive_financial(app, actor, today),
        technical: build_executive_technical(app, actor, today),
        approvals: build_executive_approvals(app, actor, today),
        schedule: build_executive_schedule(&app.deliverables, today),
        personnel: build_executive_personnel(app),
        institutional: build_executive_institutional(app, actor),
    }
}

async fn get_executive_summary(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["overview"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let today = chrono::Local::now().date_naive();
    let summary = build_executive_summary(&app, &auth.0, today);
    Json(summary).into_response()
}

// Technical Endpoints
fn parse_iso_naive_date(raw: &str) -> Option<chrono::NaiveDate> {
    extract_iso_date(raw).and_then(|iso| chrono::NaiveDate::parse_from_str(&iso, "%Y-%m-%d").ok())
}

fn collapse_whitespace_lower(raw: &str) -> String {
    raw.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn normalize_barangay_token(raw: &str) -> String {
    let mut s = collapse_whitespace_lower(raw);
    loop {
        let stripped = if let Some(rest) = s.strip_prefix("barangay ") {
            Some(rest)
        } else if let Some(rest) = s.strip_prefix("brgy. ") {
            Some(rest)
        } else if let Some(rest) = s.strip_prefix("brgy.") {
            Some(rest)
        } else if let Some(rest) = s.strip_prefix("brgy ") {
            Some(rest)
        } else if let Some(rest) = s.strip_prefix("bgy. ") {
            Some(rest)
        } else if let Some(rest) = s.strip_prefix("bgy ") {
            Some(rest)
        } else {
            None
        };
        if let Some(next) = stripped {
            s = next.trim().to_string();
        } else {
            break;
        }
    }
    s
}

fn split_alnum_words(raw: &str) -> Vec<String> {
    raw.split(|c: char| !c.is_alphanumeric() && c != '-')
        .filter(|w| !w.is_empty())
        .map(|w| w.to_lowercase())
        .collect()
}

fn contains_word_sequence(haystack: &[String], needle: &[String]) -> bool {
    if needle.is_empty() || haystack.len() < needle.len() {
        return false;
    }
    haystack.windows(needle.len()).any(|w| w == needle)
}

fn quarter_for_month(month: u32) -> &'static str {
    match month {
        1..=3 => "Q1",
        4..=6 => "Q2",
        7..=9 => "Q3",
        _ => "Q4",
    }
}

struct NormalizedBarangayMeta {
    idx: usize,
    full_norm: String,
    head_norm: String,
    head_words: Vec<String>,
    muni_aliases: Vec<String>,
    is_site_code: bool,
    is_sitio_entry: bool,
}

struct ParsedAddressSegment {
    clean_seg: String,
    clean_words: Vec<String>,
    sub_stripped_words: Vec<String>,
    is_sub_locality: bool,
}

fn build_barangay_lookup_meta(barangays: &[BarangayItem]) -> Vec<NormalizedBarangayMeta> {
    barangays
        .iter()
        .enumerate()
        .map(|(idx, b)| {
            let full_norm = normalize_barangay_token(&b.name);
            let head_raw = b.name.split(',').next().unwrap_or(&b.name);
            let head_norm = normalize_barangay_token(head_raw);
            let head_words = split_alnum_words(&head_norm);

            let mut muni_aliases = Vec::new();
            if let Some(ref muni) = b.municipality {
                let m_lower = collapse_whitespace_lower(muni);
                if !m_lower.is_empty() {
                    muni_aliases.push(m_lower.clone());
                    if let Some(base) = m_lower.strip_suffix(" city") {
                        let trimmed = base.trim();
                        if !trimmed.is_empty() {
                            muni_aliases.push(trimmed.to_string());
                        }
                    }
                    if m_lower.contains("jose abad santos") || m_lower.contains("(jas)") {
                        muni_aliases.push("jose abad santos".to_string());
                        muni_aliases.push("jas".to_string());
                    }
                    if m_lower.contains("don marcelino") {
                        muni_aliases.push("don mar".to_string());
                    }
                }
            }

            let upper_name = b.name.trim().to_uppercase();
            let muni_raw = b.municipality.as_deref().unwrap_or("");
            let is_site_code = upper_name.starts_with("LC")
                || upper_name.starts_with("PA_")
                || muni_raw.eq_ignore_ascii_case("Load Center / Site Code")
                || muni_raw.eq_ignore_ascii_case("Headquarters / Base");
            let is_sitio_entry = head_norm.starts_with("sitio ")
                || head_norm.starts_with("purok ")
                || head_norm.starts_with("prk ");

            NormalizedBarangayMeta {
                idx,
                full_norm,
                head_norm,
                head_words,
                muni_aliases,
                is_site_code,
                is_sitio_entry,
            }
        })
        .collect()
}

fn address_matches_municipality(full_addr_lower: &str, meta: &NormalizedBarangayMeta) -> bool {
    meta.muni_aliases
        .iter()
        .any(|alias| !alias.is_empty() && full_addr_lower.contains(alias))
}

fn match_address_to_barangay(raw_addr: &str, metas: &[NormalizedBarangayMeta]) -> Option<usize> {
    let full_norm = normalize_barangay_token(raw_addr);
    if full_norm.is_empty() {
        return None;
    }
    let full_lower = collapse_whitespace_lower(raw_addr);

    // Tier 1: Exact normalized full barangay name match
    if let Some(found) = metas
        .iter()
        .filter(|m| m.full_norm == full_norm)
        .min_by_key(|m| (m.is_site_code, std::cmp::Reverse(m.head_norm.len())))
    {
        return Some(found.idx);
    }

    let segments: Vec<ParsedAddressSegment> = raw_addr
        .split(',')
        .map(|part| {
            let raw_seg = collapse_whitespace_lower(part);
            let clean_seg = normalize_barangay_token(&raw_seg);
            let clean_words = split_alnum_words(&clean_seg);
            let is_sub_locality = raw_seg.starts_with("sitio ")
                || raw_seg.starts_with("sitio.")
                || raw_seg.starts_with("purok ")
                || raw_seg.starts_with("purok.")
                || raw_seg.starts_with("prk ")
                || raw_seg.starts_with("prk.");
            let sub_stripped = if let Some(rest) = clean_seg.strip_prefix("sitio ") {
                rest.trim()
            } else if let Some(rest) = clean_seg.strip_prefix("purok ") {
                rest.trim()
            } else if let Some(rest) = clean_seg.strip_prefix("prk ") {
                rest.trim()
            } else {
                clean_seg.as_str()
            };
            let sub_stripped_words = split_alnum_words(sub_stripped);
            ParsedAddressSegment {
                clean_seg,
                clean_words,
                sub_stripped_words,
                is_sub_locality,
            }
        })
        .filter(|s| !s.clean_seg.is_empty())
        .collect();

    // Tier 2: Exact comma-segment match (deprioritizing SITIO / PUROK segments for standard barangays)
    let mut tier2_candidates: Vec<(&NormalizedBarangayMeta, bool)> = Vec::new();
    for meta in metas {
        if meta.head_norm.len() < 3 {
            continue;
        }
        let seg_match = if meta.is_sitio_entry {
            segments.iter().any(|s| s.clean_seg == meta.head_norm)
        } else {
            segments
                .iter()
                .any(|s| !s.is_sub_locality && s.clean_seg == meta.head_norm)
        };
        if seg_match {
            let muni_hit = address_matches_municipality(&full_lower, meta);
            tier2_candidates.push((meta, muni_hit));
        }
    }
    if let Some((best, _)) = tier2_candidates.into_iter().max_by_key(|(m, muni_hit)| {
        (
            !m.is_site_code,
            *muni_hit,
            !m.is_sitio_entry,
            m.head_norm.len(),
        )
    }) {
        return Some(best.idx);
    }

    // Tier 3: Word-sequence prefix/token fallback on non-SITIO/PUROK segments (handles omitted commas like "BRGY. ALEGRE BANSALAN")
    let mut tier3_candidates: Vec<(&NormalizedBarangayMeta, bool, bool)> = Vec::new();
    for meta in metas {
        if meta.is_site_code || meta.head_norm.len() < 3 || meta.head_words.is_empty() {
            continue;
        }
        let mut matched = false;
        let mut is_prefix = false;
        for seg in segments.iter().filter(|s| !s.is_sub_locality) {
            if contains_word_sequence(&seg.clean_words, &meta.head_words) {
                matched = true;
                if seg.clean_words.starts_with(&meta.head_words) {
                    is_prefix = true;
                }
            }
        }
        if matched {
            let muni_hit = address_matches_municipality(&full_lower, meta);
            tier3_candidates.push((meta, muni_hit, is_prefix));
        }
    }
    if let Some((best, _, _)) = tier3_candidates
        .into_iter()
        .max_by_key(|(m, muni_hit, is_prefix)| (*muni_hit, *is_prefix, m.head_norm.len()))
    {
        return Some(best.idx);
    }

    // Tier 4: Deprioritized SITIO / PUROK fallback when primary barangay segment was not registered
    let mut tier4_candidates: Vec<(&NormalizedBarangayMeta, bool)> = Vec::new();
    for meta in metas {
        if meta.is_site_code || meta.head_norm.len() < 3 || meta.head_words.is_empty() {
            continue;
        }
        let matched = segments.iter().filter(|s| s.is_sub_locality).any(|seg| {
            contains_word_sequence(&seg.clean_words, &meta.head_words)
                || contains_word_sequence(&seg.sub_stripped_words, &meta.head_words)
        });
        if matched {
            let muni_hit = address_matches_municipality(&full_lower, meta);
            tier4_candidates.push((meta, muni_hit));
        }
    }
    tier4_candidates
        .into_iter()
        .max_by_key(|(m, muni_hit)| (*muni_hit, m.head_norm.len()))
        .map(|(m, _)| m.idx)
}

fn compute_barangay_snapshot_status_counts(
    latest_snapshot: Option<&AccountStatusSnapshot>,
    bgy_count: usize,
    metas: &[NormalizedBarangayMeta],
) -> (Vec<u32>, Vec<u32>, Vec<u32>) {
    let mut bgy_dormant = vec![0u32; bgy_count];
    let mut bgy_expired = vec![0u32; bgy_count];
    let mut bgy_active = vec![0u32; bgy_count];

    if let Some(snap) = latest_snapshot {
        let mut addr_cache: HashMap<String, Option<usize>> = HashMap::new();
        for rec in &snap.records {
            let Some(ref raw_addr) = rec.address else {
                continue;
            };
            let trimmed_addr = raw_addr.trim();
            if trimmed_addr.is_empty() {
                continue;
            }
            let matched_idx = if let Some(cached) = addr_cache.get(trimmed_addr) {
                *cached
            } else {
                let computed = match_address_to_barangay(trimmed_addr, metas);
                addr_cache.insert(trimmed_addr.to_string(), computed);
                computed
            };

            if let Some(idx) = matched_idx {
                match rec.account_status.as_str() {
                    "DORMANT" => bgy_dormant[idx] += 1,
                    "EXPIRED" => bgy_expired[idx] += 1,
                    "ACTIVE" => bgy_active[idx] += 1,
                    _ => {}
                }
            }
        }
    }

    (bgy_dormant, bgy_expired, bgy_active)
}

fn build_technical_summary(app: &AppState, today: chrono::NaiveDate) -> TechnicalSummaryResponse {
    use chrono::Datelike;

    // 1. Service Memos & Unit Findings Summary
    let mut memo_summary = TechnicalMemoSummary::default();
    for memo in &app.service_memos {
        let status_lower = memo.status.trim().to_lowercase();
        let is_menba = memo.memo_type.eq_ignore_ascii_case("menba");
        let team_counts = if is_menba {
            &mut memo_summary.menba
        } else {
            &mut memo_summary.dasureco
        };

        let normalized_status = if status_lower == "paid"
            || (is_menba
                && memo.is_paid == Some(true)
                && status_lower != "unattended"
                && status_lower != "in_progress")
        {
            "paid"
        } else if status_lower == "attended" || status_lower == "billed" {
            "attended"
        } else if status_lower == "in_progress" {
            "in_progress"
        } else {
            "unattended"
        };

        match normalized_status {
            "paid" => {
                memo_summary.paid += 1;
                team_counts.paid += 1;
            }
            "attended" => {
                memo_summary.attended += 1;
                team_counts.attended += 1;
            }
            "in_progress" => {
                memo_summary.in_progress += 1;
                team_counts.in_progress += 1;
            }
            _ => {
                memo_summary.unattended += 1;
                team_counts.unattended += 1;
                let days_pending = parse_iso_naive_date(&memo.date_created)
                    .map(|created| (today - created).num_days().max(0) as u32)
                    .unwrap_or(0);
                memo_summary.oldest_unattended_days = Some(
                    memo_summary
                        .oldest_unattended_days
                        .map_or(days_pending, |cur| cur.max(days_pending)),
                );
                memo_summary.overdue_memos.push(TechnicalAlertMemoItem {
                    id: memo.id.clone(),
                    memo_number: memo.memo_number.clone(),
                    memo_type: memo.memo_type.clone(),
                    title: memo.title.clone(),
                    barangays: memo.barangays.clone(),
                    assigned_personnel: memo.assigned_personnel.clone(),
                    priority: memo.priority.clone(),
                    date_created: memo.date_created.clone(),
                    days_pending,
                });
            }
        }

        if !memo.unit_findings.is_empty() {
            for unit in &memo.unit_findings {
                match unit.finding_category.trim().to_lowercase().as_str() {
                    "operational" => memo_summary.findings.operational += 1,
                    "tampered" => memo_summary.findings.tampered += 1,
                    "battery_replacement" => memo_summary.findings.battery_replacement += 1,
                    "unit_replacement" => memo_summary.findings.unit_replacement += 1,
                    "fire_damaged" => memo_summary.findings.fire_damaged += 1,
                    _ => memo_summary.findings.other += 1,
                }
            }
        } else if normalized_status != "unattended" {
            memo_summary.findings.operational += memo.findings_operational;
            memo_summary.findings.tampered += memo.findings_tampered;
            memo_summary.findings.battery_replacement += memo.findings_battery_replacement;
            memo_summary.findings.unit_replacement += memo.findings_unit_replacement;
            memo_summary.findings.fire_damaged += memo.findings_fire_damaged;
            memo_summary.findings.other += memo.findings_other;
        }
    }
    memo_summary.findings.replacement =
        memo_summary.findings.battery_replacement + memo_summary.findings.unit_replacement;
    memo_summary.overdue_memos.sort_by(|a, b| {
        b.days_pending
            .cmp(&a.days_pending)
            .then_with(|| a.date_created.cmp(&b.date_created))
            .then_with(|| a.memo_number.cmp(&b.memo_number))
    });

    // 2. Account Status Snapshot Summary & MoM Delta
    let periods = sorted_account_status_periods(&app.account_status_snapshots);
    let latest_period = periods.last().cloned();
    let previous_period = if periods.len() >= 2 {
        Some(periods[periods.len() - 2].clone())
    } else {
        None
    };
    let latest_snapshot = latest_period
        .as_ref()
        .and_then(|p| app.account_status_snapshots.get(p));

    let account_snapshot = match latest_snapshot {
        Some(snap) => {
            let counts = compute_account_status_summary(&snap.records);
            let dormant_mom_delta = previous_period
                .as_ref()
                .and_then(|p| app.account_status_snapshots.get(p))
                .map(|prev| {
                    let prev_counts = compute_account_status_summary(&prev.records);
                    counts.dormant as i64 - prev_counts.dormant as i64
                });
            TechnicalAccountSnapshotSummary {
                has_snapshot: true,
                latest_period: latest_period.clone(),
                previous_period: previous_period.clone(),
                active: counts.active as u32,
                expired: counts.expired as u32,
                dormant: counts.dormant as u32,
                never_loaded: counts.never_loaded as u32,
                total: counts.total as u32,
                dormant_mom_delta,
            }
        }
        None => {
            let active = app
                .mco_accounts
                .iter()
                .filter(|a| a.status.eq_ignore_ascii_case("Active"))
                .count() as u32;
            let dormant = app
                .mco_accounts
                .iter()
                .filter(|a| a.status.eq_ignore_ascii_case("Dormant"))
                .count() as u32;
            TechnicalAccountSnapshotSummary {
                has_snapshot: false,
                latest_period: None,
                previous_period: None,
                active,
                expired: 0,
                dormant,
                never_loaded: 0,
                total: app.mco_accounts.len() as u32,
                dormant_mom_delta: None,
            }
        }
    };

    // 3. Barangay Visit Coverage (Current Quarter) + Dormant Cross-Reference
    let current_year = today.year();
    let current_quarter = quarter_for_month(today.month()).to_string();
    let bgy_count = app.barangays_list.len();
    let metas = build_barangay_lookup_meta(&app.barangays_list);

    let mut exact_map: HashMap<String, usize> = HashMap::new();
    let mut norm_map: HashMap<String, usize> = HashMap::new();
    let mut head_map: HashMap<String, usize> = HashMap::new();
    for meta in &metas {
        let exact = app.barangays_list[meta.idx].name.trim().to_lowercase();
        exact_map.entry(exact).or_insert(meta.idx);
        norm_map.entry(meta.full_norm.clone()).or_insert(meta.idx);
    }
    for meta in metas.iter().filter(|m| !m.is_site_code) {
        head_map.entry(meta.head_norm.clone()).or_insert(meta.idx);
    }
    for meta in &metas {
        head_map.entry(meta.head_norm.clone()).or_insert(meta.idx);
    }

    let mut visited_in_quarter = vec![false; bgy_count];
    let mut last_visited_dates: Vec<Option<String>> = vec![None; bgy_count];

    for visit in &app.barangay_visits {
        let visit_exact = visit.barangay.trim().to_lowercase();
        let visit_norm = normalize_barangay_token(&visit.barangay);
        let visit_head = normalize_barangay_token(visit.barangay.split(',').next().unwrap_or(&visit.barangay));

        let resolved_idx = exact_map
            .get(&visit_exact)
            .copied()
            .or_else(|| norm_map.get(&visit_norm).copied())
            .or_else(|| head_map.get(&visit_head).copied());

        if let Some(idx) = resolved_idx {
            let visit_date_str = extract_iso_date(&visit.visit_date).unwrap_or_else(|| visit.visit_date.trim().to_string());
            if !visit_date_str.is_empty() {
                let replace = last_visited_dates[idx]
                    .as_ref()
                    .map_or(true, |cur| visit_date_str > *cur);
                if replace {
                    last_visited_dates[idx] = Some(visit_date_str.clone());
                }
            }
            if let Some(v_date) = parse_iso_naive_date(&visit.visit_date) {
                if v_date.year() == current_year && quarter_for_month(v_date.month()) == current_quarter {
                    visited_in_quarter[idx] = true;
                }
            }
        }
    }

    let (bgy_dormant, bgy_expired, bgy_active) =
        compute_barangay_snapshot_status_counts(latest_snapshot, bgy_count, &metas);

    let visited_this_quarter = visited_in_quarter.iter().filter(|&&v| v).count() as u32;
    let total_registered = bgy_count as u32;
    let unvisited_count = total_registered.saturating_sub(visited_this_quarter);

    let mut unvisited_barangays: Vec<UnvisitedBarangayAlertItem> = app
        .barangays_list
        .iter()
        .enumerate()
        .filter(|(idx, _)| !visited_in_quarter[*idx])
        .map(|(idx, b)| UnvisitedBarangayAlertItem {
            id: b.id.clone(),
            barangay: b.name.clone(),
            municipality: b
                .municipality
                .clone()
                .unwrap_or_else(|| "Davao del Sur / Occidental".to_string()),
            dormant_count: bgy_dormant[idx],
            expired_count: bgy_expired[idx],
            active_count: bgy_active[idx],
            last_visited_date: last_visited_dates[idx].clone(),
        })
        .collect();

    unvisited_barangays.sort_by(|a, b| {
        b.dormant_count
            .cmp(&a.dormant_count)
            .then_with(|| b.expired_count.cmp(&a.expired_count))
            .then_with(|| a.barangay.cmp(&b.barangay))
    });

    let barangay_coverage = TechnicalBarangayCoverageSummary {
        current_year,
        current_quarter,
        total_registered,
        visited_this_quarter,
        unvisited_count,
        unvisited_barangays,
    };

    // 4. Unit Movements Summary
    let mut movement_summary = TechnicalMovementSummary {
        total_count: app.unit_movements.len() as u32,
        ..Default::default()
    };
    for mv in &app.unit_movements {
        if mv.status.eq_ignore_ascii_case("Pending") {
            movement_summary.pending_count += 1;
            let days_age = parse_iso_naive_date(&mv.date)
                .map(|d| (today - d).num_days().max(0) as u32)
                .unwrap_or(0);
            movement_summary.recent_pending.push(PendingMovementAlertItem {
                id: mv.id.clone(),
                movement_number: mv.movement_number.clone(),
                date: mv.date.clone(),
                barangay: mv.barangay.clone(),
                project_batch: mv.project_batch.clone(),
                activity_type: mv.activity_type.clone(),
                account_name: mv.account_name.clone(),
                unit_serial_no: mv.unit_serial_no.clone(),
                personnel: mv.personnel.clone(),
                days_age,
            });
        } else if mv.status.eq_ignore_ascii_case("Completed") {
            movement_summary.completed_count += 1;
        } else if mv.status.eq_ignore_ascii_case("Verified") {
            movement_summary.verified_count += 1;
        }
    }
    movement_summary.recent_pending.sort_by(|a, b| {
        b.date
            .cmp(&a.date)
            .then_with(|| a.movement_number.cmp(&b.movement_number))
    });

    // 5. Field Travel Summary (Active today or upcoming in current week / next 7 days)
    let days_until_sunday = 6_i64 - i64::from(today.weekday().num_days_from_monday());
    let iso_week_end = today + chrono::Duration::days(days_until_sunday.max(0));
    let seven_days_out = today + chrono::Duration::days(7);
    let window_end_date = iso_week_end.max(seven_days_out);

    let mut travel_schedules: Vec<TechnicalTravelAlertItem> = Vec::new();
    let mut active_count: u32 = 0;
    let mut upcoming_count: u32 = 0;

    for sched in &app.travel_schedules {
        if sched.status.eq_ignore_ascii_case("Cancelled") {
            continue;
        }
        let Some(start) = parse_iso_naive_date(&sched.start_date) else {
            continue;
        };
        let end = parse_iso_naive_date(&sched.end_date).unwrap_or(start);

        if end >= today && start <= window_end_date {
            let is_active_today = start <= today && end >= today;
            if is_active_today {
                active_count += 1;
            } else {
                upcoming_count += 1;
            }

            let mut barangays: Vec<String> = Vec::new();
            for item in &sched.itinerary_items {
                let trimmed = item.barangay.trim();
                if !trimmed.is_empty() && !barangays.iter().any(|b| b.eq_ignore_ascii_case(trimmed)) {
                    barangays.push(trimmed.to_string());
                }
            }
            let has_overnight = sched.itinerary_items.iter().any(|item| item.is_overnight);

            travel_schedules.push(TechnicalTravelAlertItem {
                id: sched.id.clone(),
                travel_id: sched.travel_id.clone(),
                coordinator_name: sched.coordinator_name.clone(),
                coordinator_username: sched.coordinator_username.clone(),
                start_date: sched.start_date.clone(),
                end_date: sched.end_date.clone(),
                status: sched.status.clone(),
                barangays,
                has_overnight,
                is_active_today,
                general_purpose: sched.general_purpose.clone(),
            });
        }
    }

    travel_schedules.sort_by(|a, b| {
        b.is_active_today
            .cmp(&a.is_active_today)
            .then_with(|| a.start_date.cmp(&b.start_date))
            .then_with(|| a.travel_id.cmp(&b.travel_id))
    });

    let field_travels = TechnicalTravelSummary {
        active_count,
        upcoming_count,
        window_start: today.format("%Y-%m-%d").to_string(),
        window_end: window_end_date.format("%Y-%m-%d").to_string(),
        schedules: travel_schedules,
    };

    TechnicalSummaryResponse {
        unattended_service_memos: memo_summary.unattended,
        unvisited_agents: unvisited_count,
        dormant_accounts: account_snapshot.dormant,
        total_service_memos: app.service_memos.len(),
        total_travels: app.travel_schedules.len(),
        total_barangay_visits: app.barangay_visits.len(),
        total_mco_accounts: account_snapshot.total as usize,
        memo_summary,
        barangay_coverage,
        unit_movements: movement_summary,
        field_travels,
        account_snapshot,
    }
}

async fn get_technical_summary(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-alerts", "overview"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let today = chrono::Local::now().date_naive();
    Json(build_technical_summary(&app, today)).into_response()
}

fn is_memo_assigned_to(memo: &ServiceMemo, user: &PersonnelAccount) -> bool {
    let name_low = user.name.trim().to_lowercase();
    let uname_low = user.username.trim().to_lowercase();
    memo.assigned_personnel.iter().any(|p| {
        let p_low = p.trim().to_lowercase();
        (!name_low.is_empty() && (p_low.contains(&name_low) || name_low.contains(&p_low)))
            || (!uname_low.is_empty() && p_low.contains(&uname_low))
    })
}

fn extract_iso_date(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.len() >= 10 {
        let prefix = &trimmed[..10];
        let bytes = prefix.as_bytes();
        if bytes[4] == b'-'
            && bytes[7] == b'-'
            && bytes[0..4].iter().all(|b| b.is_ascii_digit())
            && bytes[5..7].iter().all(|b| b.is_ascii_digit())
            && bytes[8..10].iter().all(|b| b.is_ascii_digit())
        {
            return Some(prefix.to_string());
        }
    }
    None
}

fn resolve_unit_inspection_date(unit: &UnitFinding, memo: &ServiceMemo) -> String {
    unit.inspection_date
        .as_deref()
        .and_then(extract_iso_date)
        .or_else(|| memo.date_attended.as_deref().and_then(extract_iso_date))
        .or_else(|| extract_iso_date(&unit.recorded_at))
        .or_else(|| extract_iso_date(&memo.date_created))
        .unwrap_or_else(|| memo.date_created.clone())
}

fn normalize_memo_unit_dates(mut memo: ServiceMemo) -> ServiceMemo {
    let resolved: Vec<String> = memo
        .unit_findings
        .iter()
        .map(|u| resolve_unit_inspection_date(u, &memo))
        .collect();
    for (unit, date) in memo.unit_findings.iter_mut().zip(resolved) {
        if unit
            .inspection_date
            .as_deref()
            .and_then(extract_iso_date)
            .is_none()
        {
            unit.inspection_date = Some(date);
        }
    }
    memo
}

#[derive(Debug, Clone, serde::Serialize, Deserialize)]
struct ServiceMemosStoreSnapshot {
    service_memos: Vec<ServiceMemo>,
}

fn prepare_service_memos_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.service_memos_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::ServiceMemos {
        pool: app.db_pool.clone(),
        path: app.service_memos_store_path.clone(),
        snap: ServiceMemosStoreSnapshot {
            service_memos: app.service_memos.clone(),
        },
    })
}

fn load_service_memos_store(app: &mut AppState, path: &PathBuf) {
    app.service_memos_store_path = Some(path.clone());
    if !path.exists() {
        return;
    }
    if let Ok(raw) = std::fs::read_to_string(path) {
        if let Ok(snapshot) = serde_json::from_str::<ServiceMemosStoreSnapshot>(&raw) {
            app.service_memos = snapshot.service_memos;
        } else if let Ok(items) = serde_json::from_str::<Vec<ServiceMemo>>(&raw) {
            app.service_memos = items;
        }
    }
}

#[derive(Deserialize)]
struct MemoFilterParams {
    assigned_to: Option<String>,
}

async fn list_service_memos(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Query(params): Query<MemoFilterParams>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-memos", "tech-my-memos", "tech-alerts", "overview"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let can_see_all = auth.0.is_admin
        || auth
            .0
            .allowed_subtabs
            .iter()
            .any(|s| s == "tech-memos" || s == "tech-alerts" || s == "overview");

    let assignee_filter = params.assigned_to.map(|a| a.to_lowercase());
    let memos: Vec<ServiceMemo> = app
        .service_memos
        .iter()
        .filter(|m| can_see_all || is_memo_assigned_to(m, &auth.0))
        .filter(|m| {
            if let Some(ref assignee_lower) = assignee_filter {
                m.assigned_personnel
                    .iter()
                    .any(|p| p.to_lowercase().contains(assignee_lower))
            } else {
                true
            }
        })
        .cloned()
        .map(normalize_memo_unit_dates)
        .collect();
    Json(memos).into_response()
}

#[derive(Deserialize)]
struct UnitInspectionFilterParams {
    date_from: Option<String>,
    date_to: Option<String>,
}

async fn list_unit_inspections(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Query(params): Query<UnitInspectionFilterParams>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-memos", "tech-my-memos", "tech-alerts"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let can_see_all = auth.0.is_admin
        || auth
            .0
            .allowed_subtabs
            .iter()
            .any(|s| s == "tech-memos" || s == "tech-alerts");
    let date_from = params.date_from.as_deref().and_then(extract_iso_date);
    let date_to = params.date_to.as_deref().and_then(extract_iso_date);

    let mut rows: Vec<UnitInspectionLog> = Vec::new();
    for memo in &app.service_memos {
        if !can_see_all && !is_memo_assigned_to(memo, &auth.0) {
            continue;
        }
        for unit in &memo.unit_findings {
            let inspection_date = resolve_unit_inspection_date(unit, memo);
            if let Some(ref from) = date_from {
                if inspection_date.as_str() < from.as_str() {
                    continue;
                }
            }
            if let Some(ref to) = date_to {
                if inspection_date.as_str() > to.as_str() {
                    continue;
                }
            }

            rows.push(UnitInspectionLog {
                id: unit.id.clone(),
                finding_category: unit.finding_category.clone(),
                owner_name: unit.owner_name.clone(),
                item_inspected: unit.item_inspected.clone(),
                item_other_specify: unit.item_other_specify.clone(),
                serial_number: unit.serial_number.clone(),
                location: unit.location.clone(),
                proof_photos: unit.proof_photos.clone(),
                remarks: unit.remarks.clone(),
                recorded_by: unit.recorded_by.clone(),
                recorded_at: unit.recorded_at.clone(),
                inspection_date,
                memo_id: memo.id.clone(),
                memo_number: memo.memo_number.clone(),
                memo_title: memo.title.clone(),
                memo_status: memo.status.clone(),
                date_created: memo.date_created.clone(),
                date_attended: memo.date_attended.clone(),
            });
        }
    }

    rows.sort_by(|a, b| {
        b.inspection_date
            .cmp(&a.inspection_date)
            .then_with(|| b.recorded_at.cmp(&a.recorded_at))
            .then_with(|| b.memo_number.cmp(&a.memo_number))
    });

    Json(rows).into_response()
}

#[derive(Deserialize)]
struct CreateMemoPayload {
    memo_number: String,
    memo_type: String,
    title: String,
    incident_description: String,
    assigned_personnel: Vec<String>,
    project_batch: String,
    barangays: Vec<String>,
    nature_of_request: Vec<String>,
    priority: String,
    units_for_inspection: u32,
    contractor_fee: Option<f64>,
}

async fn create_service_memo(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreateMemoPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-memos"]) {
        return err.into_response();
    }
    let pending = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        // Enforce uniqueness of reference memo_number
        if app.service_memos.iter().any(|m| m.memo_number.eq_ignore_ascii_case(&payload.memo_number)) {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "DUPLICATE_REFERENCE_NUMBER",
                    "message": format!("Reference number '{}' already exists", payload.memo_number)
                }))
            ).into_response();
        }

        let next_id_num = app
            .service_memos
            .iter()
            .filter_map(|m| m.id.rsplit('-').next()?.parse::<usize>().ok())
            .max()
            .unwrap_or(0)
            + 1;
        let id = format!("MEMO-2026-{:03}", next_id_num.max(app.service_memos.len() + 1));
        let today = chrono::Local::now().format("%Y-%m-%d").to_string();

        let new_memo = ServiceMemo {
            id,
            memo_number: payload.memo_number,
            memo_type: payload.memo_type,
            title: payload.title,
            incident_description: payload.incident_description,
            assigned_personnel: payload.assigned_personnel,
            project_batch: payload.project_batch,
            barangays: payload.barangays,
            nature_of_request: payload.nature_of_request,
            priority: payload.priority,
            units_for_inspection: payload.units_for_inspection,
            date_created: today,
            date_attended: None,
            status: "unattended".to_string(),
            findings_operational: 0,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: None,
            contractor_fee: payload.contractor_fee,
            contractor_receipt_no: None,
            is_paid: Some(false),
            proof_photos: vec![],
            unit_findings: vec![],
        };

        app.service_memos.insert(0, new_memo.clone());
        (new_memo, prepare_service_memos_persist(&app))
    };

    if let Err(err_resp) = persist_pending(pending.1).await {
        return err_resp.into_response();
    }
    (StatusCode::CREATED, Json(pending.0)).into_response()
}

#[derive(Deserialize)]
struct UpdateMemoStatusPayload {
    status: String,
    resolution_notes: Option<String>,
}

async fn update_service_memo_status(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateMemoStatusPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-memos"]) {
        return err.into_response();
    }
    let result = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        if let Some(idx) = app.service_memos.iter().position(|m| m.id == id || m.memo_number == id) {
            app.service_memos[idx].status = payload.status;
            if let Some(notes) = payload.resolution_notes {
                app.service_memos[idx].findings_notes = Some(notes);
            }
            let updated = app.service_memos[idx].clone();
            Some((updated, prepare_service_memos_persist(&app)))
        } else {
            None
        }
    };
    if let Some((updated, pending)) = result {
        if let Err(err_resp) = persist_pending(pending).await {
            return err_resp.into_response();
        }
        return (StatusCode::OK, Json(updated)).into_response();
    }
    (StatusCode::NOT_FOUND, "Memo not found").into_response()
}

#[derive(Deserialize)]
struct AttendMemoPayload {
    date_attended: String,
    findings_operational: u32,
    findings_tampered: u32,
    findings_battery_replacement: u32,
    findings_unit_replacement: u32,
    findings_fire_damaged: u32,
    findings_other: u32,
    findings_notes: Option<String>,
    contractor_fee: Option<f64>,
    contractor_receipt_no: Option<String>,
    is_paid: Option<bool>,
    proof_photos: Option<Vec<ProofPhoto>>,
    unit_findings: Option<Vec<UnitFinding>>,
    status: Option<String>,
}

async fn attend_service_memo(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<AttendMemoPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-memos", "tech-my-memos"]) {
        return err.into_response();
    }
    if let Some(ref units) = payload.unit_findings {
        for (u_idx, u) in units.iter().enumerate() {
            let label = format!("Unit #{}", u_idx + 1);
            if let Err(err_resp) = validate_proof_photos_slice(&u.proof_photos, &label) {
                return err_resp.into_response();
            }
        }
    }
    if let Some(ref photos) = payload.proof_photos {
        if let Err(err_resp) = validate_proof_photos_slice(photos, "Service memo") {
            return err_resp.into_response();
        }
    }

    let (updated, pending_memos) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor_is_admin = auth.0.is_admin;

        let Some(idx) = app.service_memos.iter().position(|m| m.id == id || m.memo_number == id) else {
            return (StatusCode::NOT_FOUND, "Memo not found").into_response();
        };

        if !actor_is_admin
            && !auth.0.allowed_subtabs.iter().any(|s| s == "tech-memos")
            && !is_memo_assigned_to(&app.service_memos[idx], &auth.0)
        {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "You can only attend service memos assigned to you."
                })),
            )
                .into_response();
        }

        let is_disbursed = app.service_memos[idx].status == "paid"
            || app.service_memos[idx].is_paid.unwrap_or(false);
        if !actor_is_admin && is_disbursed {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "DISBURSED_MEMO_LOCKED",
                    "message": "This service memo is Paid & Disbursed and locked from field edits."
                })),
            )
                .into_response();
        }

        let memo = &mut app.service_memos[idx];
        let requested_status = payload.status.as_deref().unwrap_or("attended");
        let is_in_progress = requested_status == "in_progress";
        let is_attended_edit = memo.status == "attended" && !is_disbursed && !is_in_progress;

        let effective_date = extract_iso_date(&payload.date_attended);

        if let Some(mut units) = payload.unit_findings {
            if !is_attended_edit && units.len() as u32 > memo.units_for_inspection {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": format!(
                            "Logged units ({}) cannot exceed assigned units ({}).",
                            units.len(),
                            memo.units_for_inspection
                        )
                    })),
                )
                    .into_response();
            }

            for (u_idx, u) in units.iter().enumerate() {
                if u.owner_name.trim().is_empty()
                    || u.item_inspected.trim().is_empty()
                    || u.serial_number.trim().is_empty()
                    || u.location.trim().is_empty()
                    || u.remarks.trim().is_empty()
                    || u.proof_photos.is_empty()
                    || (u.item_inspected == "Others"
                        && u.item_other_specify.as_deref().unwrap_or("").trim().is_empty())
                {
                    return (
                        StatusCode::BAD_REQUEST,
                        Json(serde_json::json!({
                            "error": format!(
                                "Unit #{} is missing required inspection fields or proof photo.",
                                u_idx + 1
                            )
                        })),
                    )
                        .into_response();
                }
            }

            if !is_in_progress && !is_attended_edit && (units.len() as u32) != memo.units_for_inspection {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": format!(
                            "All {} assigned units must be logged and saved before marking Attended (currently {}/{}).",
                            memo.units_for_inspection,
                            units.len(),
                            memo.units_for_inspection
                        )
                    })),
                )
                    .into_response();
            }

            if is_attended_edit && (units.len() as u32) < memo.units_for_inspection {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": format!(
                            "Attended memos must retain at least {} logged unit(s).",
                            memo.units_for_inspection
                        )
                    })),
                )
                    .into_response();
            }

            if is_attended_edit && (units.len() as u32) > memo.units_for_inspection {
                memo.units_for_inspection = units.len() as u32;
            }

            // Recompute category counts directly from saved unit findings
            let mut op = 0u32;
            let mut tam = 0u32;
            let mut bat = 0u32;
            let mut unit_rep = 0u32;
            let mut fire = 0u32;
            let mut other = 0u32;

            for u in &mut units {
                match u.finding_category.as_str() {
                    "operational" => op += 1,
                    "tampered" => tam += 1,
                    "battery_replacement" => bat += 1,
                    "unit_replacement" => unit_rep += 1,
                    "fire_damaged" => fire += 1,
                    _ => other += 1,
                }
                if !is_in_progress {
                    if let Some(ref d) = effective_date {
                        u.inspection_date = Some(d.clone());
                    }
                } else if u
                    .inspection_date
                    .as_deref()
                    .and_then(extract_iso_date)
                    .is_none()
                {
                    u.inspection_date = effective_date
                        .clone()
                        .or_else(|| extract_iso_date(&u.recorded_at));
                }
            }

            memo.findings_operational = op;
            memo.findings_tampered = tam;
            memo.findings_battery_replacement = bat;
            memo.findings_unit_replacement = unit_rep;
            memo.findings_fire_damaged = fire;
            memo.findings_other = other;
            memo.unit_findings = units;
        } else {
            memo.findings_operational = payload.findings_operational;
            memo.findings_tampered = payload.findings_tampered;
            memo.findings_battery_replacement = payload.findings_battery_replacement;
            memo.findings_unit_replacement = payload.findings_unit_replacement;
            memo.findings_fire_damaged = payload.findings_fire_damaged;
            memo.findings_other = payload.findings_other;
        }

        if let Some(notes) = payload.findings_notes {
            memo.findings_notes = Some(notes);
        }
        if let Some(photos) = payload.proof_photos {
            memo.proof_photos = photos;
        }
        if let Some(fee) = payload.contractor_fee {
            memo.contractor_fee = Some(fee);
        }
        if let Some(receipt) = payload.contractor_receipt_no {
            memo.contractor_receipt_no = Some(receipt);
        }

        if is_in_progress {
            memo.status = "in_progress".to_string();
            memo.date_attended = None;
        } else {
            memo.date_attended = Some(payload.date_attended);
            if let Some(paid) = payload.is_paid {
                memo.is_paid = Some(paid);
                if memo.memo_type == "menba" && paid {
                    memo.status = "paid".to_string();
                } else {
                    memo.status = "attended".to_string();
                }
            } else {
                memo.status = "attended".to_string();
            }
        }
        let updated = memo.clone();
        (updated, prepare_service_memos_persist(&app))
    };

    if let Err(err_resp) = persist_pending(pending_memos).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

#[derive(Deserialize)]
struct UpdateServiceMemoPayload {
    memo_number: String,
    memo_type: String,
    title: String,
    incident_description: String,
    assigned_personnel: Vec<String>,
    project_batch: String,
    barangays: Vec<String>,
    nature_of_request: Vec<String>,
    priority: String,
    units_for_inspection: u32,
    contractor_fee: Option<f64>,
    date_created: Option<String>,
}

async fn update_service_memo(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateServiceMemoPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-memos"]) {
        return err.into_response();
    }
    let result = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        // Check if new memo_number is used by another memo
        if app.service_memos.iter().any(|m| m.id != id && m.memo_number != id && m.memo_number.eq_ignore_ascii_case(&payload.memo_number)) {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "DUPLICATE_REFERENCE_NUMBER",
                    "message": format!("Reference number '{}' already exists", payload.memo_number)
                }))
            ).into_response();
        }

        if let Some(idx) = app.service_memos.iter().position(|m| m.id == id || m.memo_number == id) {
            let memo = &mut app.service_memos[idx];
            memo.memo_number = payload.memo_number;
            memo.memo_type = payload.memo_type;
            memo.title = payload.title;
            memo.incident_description = payload.incident_description;
            memo.assigned_personnel = payload.assigned_personnel;
            memo.project_batch = payload.project_batch;
            memo.barangays = payload.barangays;
            memo.nature_of_request = payload.nature_of_request;
            memo.priority = payload.priority;
            memo.units_for_inspection = payload.units_for_inspection;
            memo.contractor_fee = payload.contractor_fee;
            if let Some(dc) = payload.date_created {
                memo.date_created = dc;
            }
            let updated = memo.clone();
            Some((updated, prepare_service_memos_persist(&app)))
        } else {
            None
        }
    };
    if let Some((updated, pending)) = result {
        if let Err(err_resp) = persist_pending(pending).await {
            return err_resp.into_response();
        }
        return (StatusCode::OK, Json(updated)).into_response();
    }
    (StatusCode::NOT_FOUND, "Memo not found").into_response()
}

async fn delete_service_memo(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    let pending = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        if let Err(err) = verify_admin_delete_password(&app, &auth.0, &headers, &body) {
            return err.into_response();
        }
        let initial_len = app.service_memos.len();
        app.service_memos.retain(|m| m.id != id && m.memo_number != id);
        if app.service_memos.len() < initial_len {
            prepare_service_memos_persist(&app)
        } else {
            return (StatusCode::NOT_FOUND, Json(serde_json::json!({ "error": "Service memo not found" }))).into_response();
        }
    };

    if let Err(err_resp) = persist_pending(pending).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(serde_json::json!({
        "status": "deleted",
        "id": id
    }))).into_response()
}

// ==========================================
// Unit Movement and Deployment Handlers
// ==========================================

const VALID_MOVEMENT_ACTIVITIES: &[&str] = &[
    "Installation",
    "Pull-Out",
    "Replacement",
    "Transfer-In",
    "Transfer-Out",
    "Relocation",
    "Repair and Reinstallation",
];

const VALID_MOVEMENT_STATUSES: &[&str] = &["Pending", "Completed", "Verified"];

#[derive(Deserialize)]
struct MovementFilterParams {
    status: Option<String>,
    activity_type: Option<String>,
}

#[derive(Deserialize)]
struct UnitMovementPayload {
    movement_number: String,
    date: String,
    project_batch: String,
    barangay: String,
    account_name: String,
    account_no: String,
    unit_serial_no: String,
    pv_serial_no: String,
    activity_type: String,
    previous_location: String,
    new_location: String,
    personnel: String,
    status: String,
    remarks: String,
}

#[derive(Deserialize)]
struct UpdateMovementStatusPayload {
    status: String,
}

fn validate_movement_payload(payload: &UnitMovementPayload) -> Result<(), (StatusCode, Json<serde_json::Value>)> {
    let required = [
        ("Reference No.", payload.movement_number.trim()),
        ("Date", payload.date.trim()),
        ("Project Batch", payload.project_batch.trim()),
        ("Barangay", payload.barangay.trim()),
        ("Account Name", payload.account_name.trim()),
        ("Account No.", payload.account_no.trim()),
        ("Unit Serial No.", payload.unit_serial_no.trim()),
        ("PV Serial No.", payload.pv_serial_no.trim()),
        ("Previous Location", payload.previous_location.trim()),
        ("New Location", payload.new_location.trim()),
        ("Personnel", payload.personnel.trim()),
    ];

    for (label, val) in required {
        if val.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": format!("{} is required and cannot be empty.", label)
                })),
            ));
        }
    }

    if !VALID_MOVEMENT_ACTIVITIES
        .iter()
        .any(|a| a.eq_ignore_ascii_case(payload.activity_type.trim()))
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_ACTIVITY_TYPE",
                "message": "Invalid unit movement activity type."
            })),
        ));
    }

    if !VALID_MOVEMENT_STATUSES
        .iter()
        .any(|s| s.eq_ignore_ascii_case(payload.status.trim()))
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_STATUS",
                "message": "Status must be Pending, Completed, or Verified."
            })),
        ));
    }

    Ok(())
}

async fn list_unit_movements(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Query(params): Query<MovementFilterParams>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-movements", "tech-alerts", "overview"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let filtered: Vec<UnitMovement> = app
        .unit_movements
        .iter()
        .filter(|m| {
            if let Some(ref st) = params.status {
                if !m.status.eq_ignore_ascii_case(st.trim()) {
                    return false;
                }
            }
            if let Some(ref act) = params.activity_type {
                if !m.activity_type.eq_ignore_ascii_case(act.trim()) {
                    return false;
                }
            }
            true
        })
        .cloned()
        .collect();
    Json(filtered).into_response()
}

async fn create_unit_movement(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<UnitMovementPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("tech-movements", "tech-movements-edit") {
        return err.into_response();
    }
    let (new_movement, pending_movements) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let is_admin = auth.0.is_admin;

        if let Err(err) = validate_movement_payload(&payload) {
            return err.into_response();
        }

        let normalized_status = VALID_MOVEMENT_STATUSES
            .iter()
            .find(|s| s.eq_ignore_ascii_case(payload.status.trim()))
            .copied()
            .unwrap_or("Pending");

        if !is_admin && normalized_status == "Verified" {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "ADMIN_ONLY_STATUS",
                    "message": "Only administrators can verify unit movements."
                })),
            )
                .into_response();
        }

        if app
            .unit_movements
            .iter()
            .any(|m| m.movement_number.eq_ignore_ascii_case(payload.movement_number.trim()))
        {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "DUPLICATE_REFERENCE_NUMBER",
                    "message": format!("Reference number '{}' already exists", payload.movement_number.trim())
                })),
            )
                .into_response();
        }

        let next_id_num = app
            .unit_movements
            .iter()
            .filter_map(|m| m.id.rsplit('-').next()?.parse::<usize>().ok())
            .max()
            .unwrap_or(0)
            + 1;
        let id = format!("UM-2026-{:03}", next_id_num.max(app.unit_movements.len() + 1));

        let normalized_activity = VALID_MOVEMENT_ACTIVITIES
            .iter()
            .find(|a| a.eq_ignore_ascii_case(payload.activity_type.trim()))
            .copied()
            .unwrap_or("Installation")
            .to_string();

        let new_movement = UnitMovement {
            id,
            movement_number: payload.movement_number.trim().to_string(),
            date: payload.date.trim().to_string(),
            project_batch: payload.project_batch.trim().to_string(),
            barangay: payload.barangay.trim().to_string(),
            account_name: payload.account_name.trim().to_string(),
            account_no: payload.account_no.trim().to_string(),
            unit_serial_no: payload.unit_serial_no.trim().to_string(),
            pv_serial_no: payload.pv_serial_no.trim().to_string(),
            activity_type: normalized_activity,
            previous_location: payload.previous_location.trim().to_string(),
            new_location: payload.new_location.trim().to_string(),
            personnel: payload.personnel.trim().to_string(),
            status: normalized_status.to_string(),
            remarks: payload.remarks.trim().to_string(),
        };

        app.unit_movements.insert(0, new_movement.clone());
        let pending = prepare_unit_movements_persist(&app);
        (new_movement, pending)
    };

    if let Err(err_resp) = persist_pending(pending_movements).await {
        return err_resp.into_response();
    }
    (StatusCode::CREATED, Json(new_movement)).into_response()
}

async fn update_unit_movement(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UnitMovementPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("tech-movements", "tech-movements-edit") {
        return err.into_response();
    }
    let (updated, pending_movements) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let is_admin = auth.0.is_admin;

        if let Err(err) = validate_movement_payload(&payload) {
            return err.into_response();
        }

        let normalized_status = VALID_MOVEMENT_STATUSES
            .iter()
            .find(|s| s.eq_ignore_ascii_case(payload.status.trim()))
            .copied()
            .unwrap_or("Pending");

        if !is_admin && normalized_status == "Verified" {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "ADMIN_ONLY_STATUS",
                    "message": "Only administrators can set a movement to Verified."
                })),
            )
                .into_response();
        }

        if app.unit_movements.iter().any(|m| {
            m.id != id
                && m.movement_number != id
                && m.movement_number.eq_ignore_ascii_case(payload.movement_number.trim())
        }) {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "DUPLICATE_REFERENCE_NUMBER",
                    "message": format!("Reference number '{}' already exists", payload.movement_number.trim())
                })),
            )
                .into_response();
        }

        let Some(existing_idx) = app
            .unit_movements
            .iter()
            .position(|m| m.id == id || m.movement_number == id)
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Unit movement not found" })),
            )
                .into_response();
        };

        if !is_admin && app.unit_movements[existing_idx].status.eq_ignore_ascii_case("Verified") {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "VERIFIED_LOCKED",
                    "message": "Verified unit movements are locked and can only be modified by an administrator."
                })),
            )
                .into_response();
        }

        let normalized_activity = VALID_MOVEMENT_ACTIVITIES
            .iter()
            .find(|a| a.eq_ignore_ascii_case(payload.activity_type.trim()))
            .copied()
            .unwrap_or("Installation")
            .to_string();

        let movement = &mut app.unit_movements[existing_idx];
        movement.movement_number = payload.movement_number.trim().to_string();
        movement.date = payload.date.trim().to_string();
        movement.project_batch = payload.project_batch.trim().to_string();
        movement.barangay = payload.barangay.trim().to_string();
        movement.account_name = payload.account_name.trim().to_string();
        movement.account_no = payload.account_no.trim().to_string();
        movement.unit_serial_no = payload.unit_serial_no.trim().to_string();
        movement.pv_serial_no = payload.pv_serial_no.trim().to_string();
        movement.activity_type = normalized_activity;
        movement.previous_location = payload.previous_location.trim().to_string();
        movement.new_location = payload.new_location.trim().to_string();
        movement.personnel = payload.personnel.trim().to_string();
        movement.status = normalized_status.to_string();
        movement.remarks = payload.remarks.trim().to_string();
        let updated = movement.clone();
        let pending = prepare_unit_movements_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_movements).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn update_unit_movement_status(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateMovementStatusPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("tech-movements", "tech-movements-edit") {
        return err.into_response();
    }
    let (updated, pending_movements) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let is_admin = auth.0.is_admin;

        let Some(normalized_status) = VALID_MOVEMENT_STATUSES
            .iter()
            .find(|s| s.eq_ignore_ascii_case(payload.status.trim()))
            .copied()
        else {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "INVALID_STATUS",
                    "message": "Status must be Pending, Completed, or Verified."
                })),
            )
                .into_response();
        };

        if !is_admin && normalized_status == "Verified" {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "ADMIN_ONLY_STATUS",
                    "message": "Only administrators can verify unit movements."
                })),
            )
                .into_response();
        }

        let Some(existing_idx) = app
            .unit_movements
            .iter()
            .position(|m| m.id == id || m.movement_number == id)
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Unit movement not found" })),
            )
                .into_response();
        };

        if !is_admin && app.unit_movements[existing_idx].status.eq_ignore_ascii_case("Verified") {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "VERIFIED_LOCKED",
                    "message": "Verified unit movements are locked and can only be changed by an administrator."
                })),
            )
                .into_response();
        }

        app.unit_movements[existing_idx].status = normalized_status.to_string();
        let updated = app.unit_movements[existing_idx].clone();
        let pending = prepare_unit_movements_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_movements).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn delete_unit_movement(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    let pending_movements = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        if let Err(err) = verify_admin_delete_password(&app, &auth.0, &headers, &body) {
            return err.into_response();
        }

        let initial_len = app.unit_movements.len();
        app.unit_movements.retain(|m| m.id != id && m.movement_number != id);
        if app.unit_movements.len() < initial_len {
            prepare_unit_movements_persist(&app)
        } else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Unit movement not found" })),
            )
                .into_response();
        }
    };

    if let Err(err_resp) = persist_pending(pending_movements).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(serde_json::json!({
        "status": "deleted",
        "id": id
    })))
        .into_response()
}

fn prepare_field_travel_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.travel_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::FieldTravel {
        pool: app.db_pool.clone(),
        path: app.travel_store_path.clone(),
        snap: FieldTravelStoreSnapshot {
            travel_schedules: app.travel_schedules.clone(),
            travel_sequence_counters: app.travel_sequence_counters.clone(),
            travel_requests: app.travel_requests.clone(),
            ta_sequence_counters: app.ta_sequence_counters.clone(),
            allowance_rate_config: Some(app.allowance_rate_config.clone()),
        },
    })
}

fn load_field_travel_store(app: &mut AppState, path: &PathBuf) {
    app.travel_store_path = Some(path.clone());
    if path.exists() {
        if let Ok(raw) = std::fs::read_to_string(path) {
            if let Ok(snapshot) = serde_json::from_str::<FieldTravelStoreSnapshot>(&raw) {
                app.travel_schedules = snapshot.travel_schedules;
                app.travel_sequence_counters = snapshot.travel_sequence_counters;
                app.travel_requests = snapshot.travel_requests;
                app.ta_sequence_counters = snapshot.ta_sequence_counters;
                if let Some(cfg) = snapshot.allowance_rate_config {
                    if cfg.base_daily_rate > 0.0 && cfg.base_daily_rate.is_finite() {
                        app.allowance_rate_config = cfg;
                    }
                }
            }
        }
    }
    // Reconcile counters against existing schedules so sequences are strictly monotonic
    for sched in &app.travel_schedules {
        if let Some((yr, seq)) = parse_travel_tr_number(&sched.travel_id) {
            let entry = app.travel_sequence_counters.entry(yr).or_insert(0);
            if seq > *entry {
                *entry = seq;
            }
        }
    }
    // Reconcile TA sequence counters and normalize legacy fields
    for req in &mut app.travel_requests {
        if req.ta_id.trim().is_empty() {
            req.ta_id = req.id.clone();
        }
        if req.grand_total <= 0.0 && req.amount > 0.0 {
            req.grand_total = req.amount;
        }
        if req.coordinator_name.trim().is_empty() && !req.personnel.trim().is_empty() {
            req.coordinator_name = req.personnel.clone();
        }
        if let Some((yr, seq)) = parse_travel_ta_number(&req.id) {
            let entry = app.ta_sequence_counters.entry(yr).or_insert(0);
            if seq > *entry {
                *entry = seq;
            }
        }
    }
}

fn parse_travel_ta_number(ta_id: &str) -> Option<(u32, u32)> {
    let parts: Vec<&str> = ta_id.trim().split('-').collect();
    if parts.len() == 4 && parts[0].eq_ignore_ascii_case("SBU") && parts[1].eq_ignore_ascii_case("TA") {
        let year = parts[2].parse::<u32>().ok()?;
        let seq = parts[3].parse::<u32>().ok()?;
        return Some((year, seq));
    }
    if parts.len() == 3 && parts[0].eq_ignore_ascii_case("TA") {
        let year = parts[1].parse::<u32>().ok()?;
        let seq = parts[2].parse::<u32>().ok()?;
        return Some((year, seq));
    }
    None
}

fn next_travel_allowance_number(app: &mut AppState, year: u32) -> String {
    let existing_max = app
        .travel_requests
        .iter()
        .filter_map(|r| parse_travel_ta_number(&r.id))
        .filter(|(y, _)| *y == year)
        .map(|(_, seq)| seq)
        .max()
        .unwrap_or(0);

    let counter = app.ta_sequence_counters.entry(year).or_insert(0);
    let next_seq = (*counter).max(existing_max) + 1;
    *counter = next_seq;
    format!("SBU-TA-{}-{:04}", year, next_seq)
}

fn round_currency(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

fn format_hhmm_to_12h(raw: &str) -> String {
    let trimmed = raw.trim();
    let mut parts = trimmed.split(':');
    let (Some(h_str), Some(m_str)) = (parts.next(), parts.next()) else {
        return trimmed.to_string();
    };
    let (Ok(h24), Ok(min)) = (h_str.parse::<u32>(), m_str.parse::<u32>()) else {
        return trimmed.to_string();
    };
    let period = if h24 >= 12 { "PM" } else { "AM" };
    let h12 = if h24 % 12 == 0 { 12 } else { h24 % 12 };
    format!("{}:{:02} {}", h12, min, period)
}

fn format_combined_time_window(start_hhmm: &str, end_hhmm: &str) -> String {
    if start_hhmm.is_empty() || end_hhmm.is_empty() {
        return "—".to_string();
    }
    format!("{}–{}", format_hhmm_to_12h(start_hhmm), format_hhmm_to_12h(end_hhmm))
}

fn compute_policy_daily_amount(
    config: &AllowanceRateConfig,
    barangays: &[String],
    is_overnight: bool,
    via_gensan: bool,
) -> (f64, f64) {
    let mut location_multiplier = 1.0_f64;
    for bgy in barangays {
        let lower_bgy = bgy.to_lowercase();
        for rule in &config.location_multipliers {
            let key = rule.location_name.trim().to_lowercase();
            if !key.is_empty() && lower_bgy.contains(&key) && rule.multiplier > location_multiplier {
                location_multiplier = rule.multiplier;
            }
        }
    }
    let overnight_mult = if is_overnight {
        config.overnight_multiplier
    } else {
        1.0
    };
    let gensan_mult = if via_gensan {
        config.via_gensan_multiplier
    } else {
        1.0
    };
    let computed = round_currency(config.base_daily_rate * overnight_mult * gensan_mult * location_multiplier);
    (location_multiplier, computed)
}

#[derive(Deserialize, Clone)]
struct DailyAllowanceInput {
    visit_date: String,
    requested_amount: f64,
    #[serde(default)]
    remarks: String,
}

fn build_daily_allowances_from_schedule(
    ta_id: &str,
    sched: &FieldTravelSchedule,
    config: &AllowanceRateConfig,
    via_gensan: bool,
    overrides: &[DailyAllowanceInput],
) -> Result<Vec<DailyAllowanceDetail>, (StatusCode, Json<serde_json::Value>)> {
    let mut items = sched.itinerary_items.clone();
    sort_itinerary_chronologically(&mut items);

    let mut distinct_dates: Vec<String> = Vec::new();
    for item in &items {
        if !distinct_dates.iter().any(|d| d == &item.visit_date) {
            distinct_dates.push(item.visit_date.clone());
        }
    }

    if distinct_dates.is_empty() {
        distinct_dates.push(sched.start_date.clone());
    }

    let mut rows = Vec::new();
    for (idx, date) in distinct_dates.iter().enumerate() {
        let day_items: Vec<&FieldVisitItineraryItem> = items
            .iter()
            .filter(|it| &it.visit_date == date)
            .collect();

        let mut barangays: Vec<String> = Vec::new();
        for it in &day_items {
            if !it.barangay.trim().is_empty()
                && !barangays.iter().any(|b| b.eq_ignore_ascii_case(it.barangay.trim()))
            {
                barangays.push(it.barangay.trim().to_string());
            }
        }

        let earliest_start = day_items
            .iter()
            .map(|it| it.start_time.as_str())
            .min()
            .unwrap_or("08:00");
        let latest_end = day_items
            .iter()
            .map(|it| it.end_time.as_str())
            .max()
            .unwrap_or("17:00");
        let time_window = format_combined_time_window(earliest_start, latest_end);
        let is_overnight = day_items.iter().any(|it| it.is_overnight);

        let (location_multiplier, policy_computed_amount) =
            compute_policy_daily_amount(config, &barangays, is_overnight, via_gensan);

        let override_row = overrides.iter().find(|o| o.visit_date.trim() == date);
        let requested_amount = if let Some(ov) = override_row {
            if !ov.requested_amount.is_finite() || ov.requested_amount < 0.0 {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "VALIDATION_ERROR",
                        "message": format!("Requested allowance for {} must be ₱0.00 or greater.", date)
                    })),
                ));
            }
            round_currency(ov.requested_amount)
        } else {
            policy_computed_amount
        };

        let remarks = override_row
            .map(|ov| ov.remarks.trim().to_string())
            .unwrap_or_default();

        rows.push(DailyAllowanceDetail {
            id: format!("DA-{}-{}", ta_id, idx + 1),
            ta_id: ta_id.to_string(),
            visit_date: date.clone(),
            barangays,
            time_window,
            is_overnight,
            location_multiplier,
            policy_computed_amount,
            requested_amount,
            remarks,
        });
    }

    Ok(rows)
}

fn can_approve_ta(user: &PersonnelAccount) -> bool {
    user.is_admin || user.allowed_subtabs.iter().any(|s| s == "req-travel-allowance-approve")
}

fn is_self_request_actor(actor: &PersonnelAccount, req: &TravelAllowanceRequest) -> bool {
    (!req.coordinator_username.trim().is_empty()
        && actor.username.eq_ignore_ascii_case(req.coordinator_username.trim()))
        || (!req.created_by_username.trim().is_empty()
            && actor.username.eq_ignore_ascii_case(req.created_by_username.trim()))
        || (!req.coordinator_id.trim().is_empty() && actor.id == req.coordinator_id.trim())
        || (!req.created_by_id.trim().is_empty() && actor.id == req.created_by_id.trim())
}

fn parse_travel_tr_number(travel_id: &str) -> Option<(u32, u32)> {
    let parts: Vec<&str> = travel_id.trim().split('-').collect();
    if parts.len() == 4 && parts[0].eq_ignore_ascii_case("SBU") && parts[1].eq_ignore_ascii_case("TR") {
        let year = parts[2].parse::<u32>().ok()?;
        let seq = parts[3].parse::<u32>().ok()?;
        return Some((year, seq));
    }
    None
}

fn next_travel_transaction_number(app: &mut AppState, year: u32) -> String {
    let existing_max = app
        .travel_schedules
        .iter()
        .filter_map(|s| parse_travel_tr_number(&s.travel_id))
        .filter(|(y, _)| *y == year)
        .map(|(_, seq)| seq)
        .max()
        .unwrap_or(0);

    let counter = app.travel_sequence_counters.entry(year).or_insert(0);
    let next_seq = (*counter).max(existing_max) + 1;
    *counter = next_seq;
    format!("SBU-TR-{}-{:04}", year, next_seq)
}

fn parse_iso_date(raw: &str) -> Result<chrono::NaiveDate, (StatusCode, Json<serde_json::Value>)> {
    let trimmed = raw.trim();
    chrono::NaiveDate::parse_from_str(trimmed, "%Y-%m-%d").map_err(|_| {
        (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": format!("Invalid date '{}'. Expected YYYY-MM-DD format.", trimmed)
            })),
        )
    })
}

fn parse_hhmm_time(raw: &str) -> Result<chrono::NaiveTime, (StatusCode, Json<serde_json::Value>)> {
    let trimmed = raw.trim();
    chrono::NaiveTime::parse_from_str(trimmed, "%H:%M").map_err(|_| {
        (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": format!("Invalid time '{}'. Expected HH:MM (24-hour) format.", trimmed)
            })),
        )
    })
}

fn sort_itinerary_chronologically(items: &mut Vec<FieldVisitItineraryItem>) {
    items.sort_by(|a, b| {
        a.visit_date
            .cmp(&b.visit_date)
            .then_with(|| a.start_time.cmp(&b.start_time))
            .then_with(|| a.end_time.cmp(&b.end_time))
            .then_with(|| a.barangay.cmp(&b.barangay))
    });
}

#[derive(Deserialize)]
struct TravelListQuery {
    #[serde(default)]
    scope: Option<String>, // "mine" | "all"
    #[serde(default)]
    search: Option<String>,
    #[serde(default)]
    status: Option<String>,
}

async fn list_travel_schedules(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Query(query): Query<TravelListQuery>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&[
        "tech-travels",
        "req-travel-allowance",
        "req-travel-allowance-approve",
        "tech-alerts",
    ]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let actor = &auth.0;

    let is_approver = can_approve_ta(actor);
    let requested_scope = query
        .scope
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(if is_approver { "all" } else { "mine" });
    // Non-admin coordinators without approver permission only see their own schedules.
    let scope = if is_approver { requested_scope } else { "mine" };

    let search = query
        .search
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .unwrap_or_default();

    let status_filter = query
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("all"));

    let mut list: Vec<FieldTravelSchedule> = app
        .travel_schedules
        .iter()
        .filter(|s| {
            let is_owner = s.coordinator_username.eq_ignore_ascii_case(&actor.username)
                || s.coordinator_id == actor.id;
            if scope.eq_ignore_ascii_case("mine") && !is_owner {
                return false;
            }
            if !actor.is_admin && s.status == "Draft" && !is_owner {
                return false;
            }
            if let Some(st) = status_filter {
                if !s.status.eq_ignore_ascii_case(st) {
                    return false;
                }
            }
            if !search.is_empty() {
                let matches_id = s.travel_id.to_lowercase().contains(&search);
                let matches_bgy = s
                    .itinerary_items
                    .iter()
                    .any(|it| it.barangay.to_lowercase().contains(&search));
                let matches_coord = s.coordinator_name.to_lowercase().contains(&search);
                let matches_purpose = s.general_purpose.to_lowercase().contains(&search);
                if !matches_id && !matches_bgy && !matches_coord && !matches_purpose {
                    return false;
                }
            }
            true
        })
        .cloned()
        .collect();

    for s in &mut list {
        sort_itinerary_chronologically(&mut s.itinerary_items);
    }

    list.sort_by(|a, b| {
        b.start_date
            .cmp(&a.start_date)
            .then_with(|| b.travel_id.cmp(&a.travel_id))
    });

    Json(list).into_response()
}

#[derive(Deserialize)]
struct TravelLookupQuery {
    travel_id: String,
}

async fn lookup_travel_schedule_for_allowance(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Query(query): Query<TravelLookupQuery>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&[
        "tech-travels",
        "req-travel-allowance",
        "req-travel-allowance-approve",
    ]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let actor = &auth.0;

    let key = query.travel_id.trim();
    if key.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Travel ID is required for lookup."
            })),
        )
            .into_response();
    }

    let Some(found) = app
        .travel_schedules
        .iter()
        .find(|s| s.travel_id.eq_ignore_ascii_case(key))
    else {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({
                "error": "NOT_FOUND",
                "message": format!("Travel schedule '{}' was not found.", key)
            })),
        )
            .into_response();
    };

    let is_owner = found.coordinator_username.eq_ignore_ascii_case(&actor.username)
        || found.coordinator_id == actor.id;
    if !actor.is_admin && !is_owner {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "You can only look up and link your own travel schedules."
            })),
        )
            .into_response();
    }

    if found.status != "Saved - Awaiting Travel Allowance Request" {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "INELIGIBLE_TRAVEL_STATUS",
                "message": format!(
                    "Travel schedule '{}' has status '{}' and cannot be linked. Only schedules in 'Saved - Awaiting Travel Allowance Request' status are eligible.",
                    found.travel_id, found.status
                )
            })),
        )
            .into_response();
    }

    let mut clean = found.clone();
    sort_itinerary_chronologically(&mut clean.itinerary_items);
    Json(clean).into_response()
}

#[derive(Deserialize, Clone)]
struct ItineraryItemInput {
    #[serde(default)]
    itinerary_id: Option<String>,
    visit_date: String,
    start_time: String,
    end_time: String,
    #[serde(default)]
    project_batch: String,
    barangay: String,
    #[serde(default)]
    planned_activities: String,
    #[serde(default)]
    is_overnight: bool,
    #[serde(default)]
    remarks: String,
}

#[derive(Deserialize)]
struct CreateTravelPayload {
    #[serde(default)]
    coordinator_username: Option<String>,
    start_date: String,
    end_date: String,
    default_project_batch: String,
    transportation: String,
    general_purpose: String,
    #[serde(default)]
    general_remarks: String,
    #[serde(default)]
    save_as_draft: bool,
    #[serde(default)]
    itinerary_items: Vec<ItineraryItemInput>,
}

#[derive(Deserialize)]
struct UpdateTravelPayload {
    start_date: String,
    end_date: String,
    default_project_batch: String,
    transportation: String,
    general_purpose: String,
    #[serde(default)]
    general_remarks: String,
    #[serde(default)]
    save_as_draft: bool,
    #[serde(default)]
    itinerary_items: Vec<ItineraryItemInput>,
}

#[derive(Deserialize)]
struct AmendTravelPayload {
    reason: String,
    start_date: String,
    end_date: String,
    default_project_batch: String,
    transportation: String,
    general_purpose: String,
    #[serde(default)]
    general_remarks: String,
    #[serde(default)]
    itinerary_items: Vec<ItineraryItemInput>,
}

#[derive(Deserialize)]
struct CancelTravelPayload {
    #[serde(default)]
    reason: Option<String>,
}

#[derive(Deserialize)]
struct CreateAllowanceFromTravelPayload {
    amount: f64,
    #[serde(default)]
    remarks: Option<String>,
}

#[derive(Deserialize)]
struct CreateTravelAllowanceRequestPayload {
    #[serde(default)]
    travel_id: Option<String>,
    #[serde(default)]
    via_gensan: bool,
    #[serde(default)]
    transportation: Option<String>,
    #[serde(default)]
    route_details: String,
    #[serde(default)]
    other_travel_details: String,
    #[serde(default)]
    daily_allowances: Vec<DailyAllowanceInput>,
    #[serde(default)]
    incidental_fund: IncidentalFundRequest,
    #[serde(default)]
    submit: bool,
    // Legacy quick-link fallback fields
    #[serde(default)]
    remarks: Option<String>,
    #[serde(default)]
    amount: f64,
}

#[derive(Deserialize)]
struct UpdateTravelAllowanceRequestPayload {
    #[serde(default)]
    via_gensan: bool,
    #[serde(default)]
    transportation: Option<String>,
    #[serde(default)]
    route_details: String,
    #[serde(default)]
    other_travel_details: String,
    #[serde(default)]
    daily_allowances: Vec<DailyAllowanceInput>,
    #[serde(default)]
    incidental_fund: IncidentalFundRequest,
    #[serde(default)]
    submit: bool,
    #[serde(default)]
    remarks: Option<String>,
}

#[derive(Deserialize)]
struct DecideTravelAllowancePayload {
    decision: String, // "approve" | "disapprove" | "return"
    #[serde(default)]
    remarks: String,
}

#[derive(Deserialize)]
struct CancelTravelAllowancePayload {
    #[serde(default)]
    reason: String,
}

#[derive(Deserialize)]
struct LocationRateMultiplierInput {
    #[serde(default)]
    id: Option<String>,
    location_name: String,
    multiplier: f64,
    #[serde(default)]
    notes: String,
}

#[derive(Deserialize)]
struct UpdateAllowanceRateConfigPayload {
    base_daily_rate: f64,
    overnight_multiplier: f64,
    via_gensan_multiplier: f64,
    #[serde(default)]
    location_multipliers: Vec<LocationRateMultiplierInput>,
}

fn validate_travel_header_and_itinerary(
    app: &AppState,
    travel_id: &str,
    start_date_raw: &str,
    end_date_raw: &str,
    default_batch_raw: &str,
    transportation_raw: &str,
    purpose_raw: &str,
    items: &[ItineraryItemInput],
    is_draft: bool,
) -> Result<(String, String, String, String, String, Vec<FieldVisitItineraryItem>), (StatusCode, Json<serde_json::Value>)> {
    let start_date_str = start_date_raw.trim().to_string();
    let end_date_str = end_date_raw.trim().to_string();
    let start_naive = parse_iso_date(&start_date_str)?;
    let end_naive = parse_iso_date(&end_date_str)?;

    if end_naive < start_naive {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "End Date cannot be earlier than Start Date."
            })),
        ));
    }

    let default_batch = default_batch_raw.trim().to_string();
    let transportation = transportation_raw.trim().to_string();
    let general_purpose = purpose_raw.trim().to_string();

    if !is_draft {
        if default_batch.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "Default Project Batch is required."
                })),
            ));
        }
        if transportation.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "Transportation mode is required."
                })),
            ));
        }
        if general_purpose.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "General Purpose of Travel is required."
                })),
            ));
        }
        if items.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "At least one daily itinerary row is required before saving."
                })),
            ));
        }
    }

    let mut built_items = Vec::with_capacity(items.len());
    for (idx, row) in items.iter().enumerate() {
        let visit_date_str = row.visit_date.trim().to_string();
        let visit_naive = parse_iso_date(&visit_date_str)?;
        if visit_naive < start_naive || visit_naive > end_naive {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": format!(
                        "Itinerary row #{} Visit Date ({}) must be between Start Date ({}) and End Date ({}).",
                        idx + 1,
                        visit_date_str,
                        start_date_str,
                        end_date_str
                    )
                })),
            ));
        }

        let start_time_str = row.start_time.trim().to_string();
        let end_time_str = row.end_time.trim().to_string();
        let start_t = parse_hhmm_time(&start_time_str)?;
        let end_t = parse_hhmm_time(&end_time_str)?;
        if end_t <= start_t {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": format!(
                        "Itinerary row #{} End Time ({}) must be later than Start Time ({}).",
                        idx + 1,
                        end_time_str,
                        start_time_str
                    )
                })),
            ));
        }

        let (barangay_name, _) = resolve_admin_barangay(app, &row.barangay)?;
        let activities = row.planned_activities.trim().to_string();
        if !is_draft && activities.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": format!(
                        "Itinerary row #{} ({}) requires Planned Activities.",
                        idx + 1,
                        barangay_name
                    )
                })),
            ));
        }

        let row_batch = {
            let b = row.project_batch.trim();
            if b.is_empty() {
                default_batch.clone()
            } else {
                b.to_string()
            }
        };

        let itinerary_id = row
            .itinerary_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("ITN-{}-{:02}", travel_id.rsplit('-').next().unwrap_or("0000"), idx + 1));

        built_items.push(FieldVisitItineraryItem {
            itinerary_id,
            travel_id: travel_id.to_string(),
            visit_date: visit_date_str,
            start_time: start_time_str,
            end_time: end_time_str,
            project_batch: row_batch,
            barangay: barangay_name,
            planned_activities: activities,
            is_overnight: row.is_overnight,
            remarks: row.remarks.trim().to_string(),
        });
    }

    sort_itinerary_chronologically(&mut built_items);

    Ok((
        start_date_str,
        end_date_str,
        default_batch,
        transportation,
        general_purpose,
        built_items,
    ))
}

async fn create_travel_schedule(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreateTravelPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-travels"]) {
        return err.into_response();
    }
    let (new_schedule, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor = &auth.0;

        // Determine coordinator: auto-populated from active user session (Admin may optionally specify a target coordinator when creating from a swimlane)
        let (coord_id, coord_username, coord_name) = if actor.is_admin {
            if let Some(ref target_uname) = payload.coordinator_username {
                let trimmed = target_uname.trim();
                if !trimmed.is_empty() {
                    if let Some(u) = app
                        .personnel_accounts
                        .iter()
                        .find(|p| p.username.eq_ignore_ascii_case(trimmed) && p.is_active)
                    {
                        (u.id.clone(), u.username.clone(), u.name.clone())
                    } else {
                        (actor.id.clone(), actor.username.clone(), actor.name.clone())
                    }
                } else {
                    (actor.id.clone(), actor.username.clone(), actor.name.clone())
                }
            } else {
                (actor.id.clone(), actor.username.clone(), actor.name.clone())
            }
        } else {
            (actor.id.clone(), actor.username.clone(), actor.name.clone())
        };

        let current_year = chrono::Local::now().format("%Y").to_string().parse::<u32>().unwrap_or(2026);
        let travel_id = next_travel_transaction_number(&mut app, current_year);

        let (start_date, end_date, default_batch, transportation, general_purpose, itinerary_items) =
            match validate_travel_header_and_itinerary(
                &app,
                &travel_id,
                &payload.start_date,
                &payload.end_date,
                &payload.default_project_batch,
                &payload.transportation,
                &payload.general_purpose,
                &payload.itinerary_items,
                payload.save_as_draft,
            ) {
                Ok(v) => v,
                Err(err) => return err.into_response(),
            };

        let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
        let status = if payload.save_as_draft {
            "Draft".to_string()
        } else {
            "Saved - Awaiting Travel Allowance Request".to_string()
        };

        let new_schedule = FieldTravelSchedule {
            id: travel_id.clone(),
            travel_id,
            coordinator_id: coord_id,
            coordinator_username: coord_username,
            coordinator_name: coord_name,
            start_date,
            end_date,
            default_project_batch: default_batch,
            transportation,
            general_purpose,
            general_remarks: payload.general_remarks.trim().to_string(),
            status,
            linked_allowance_request_id: None,
            itinerary_items,
            amendment_logs: Vec::new(),
            cancellation_reason: None,
            created_at: now_str.clone(),
            updated_at: now_str,
        };

        app.travel_schedules.insert(0, new_schedule.clone());
        let pending = prepare_field_travel_persist(&app);
        (new_schedule, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (StatusCode::CREATED, Json(new_schedule)).into_response()
}

async fn update_travel_schedule(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateTravelPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-travels"]) {
        return err.into_response();
    }
    let (result, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor = &auth.0;

        let Some(idx) = app
            .travel_schedules
            .iter()
            .position(|s| s.id == id || s.travel_id.eq_ignore_ascii_case(&id))
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "NOT_FOUND", "message": "Travel schedule not found." })),
            )
                .into_response();
        };

        let existing = app.travel_schedules[idx].clone();
        if !actor.is_admin && !existing.coordinator_username.eq_ignore_ascii_case(&actor.username) {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "You can only edit your own travel schedules."
                })),
            )
                .into_response();
        }

        if existing.status == "Linked to Travel Allowance Request" || existing.status == "Amended" {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "IMMUTABLE_LINKED_SCHEDULE",
                    "message": "This schedule is linked to a Travel Allowance Request and cannot be edited silently. Use the explicit Amend action."
                })),
            )
                .into_response();
        }

        if existing.status == "Cancelled" {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "CANCELLED_SCHEDULE",
                    "message": "Cancelled schedules cannot be edited."
                })),
            )
                .into_response();
        }

        let (start_date, end_date, default_batch, transportation, general_purpose, itinerary_items) =
            match validate_travel_header_and_itinerary(
                &app,
                &existing.travel_id,
                &payload.start_date,
                &payload.end_date,
                &payload.default_project_batch,
                &payload.transportation,
                &payload.general_purpose,
                &payload.itinerary_items,
                payload.save_as_draft,
            ) {
                Ok(v) => v,
                Err(err) => return err.into_response(),
            };

        let next_status = if payload.save_as_draft && existing.status == "Draft" {
            "Draft".to_string()
        } else {
            "Saved - Awaiting Travel Allowance Request".to_string()
        };

        let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
        let updated = &mut app.travel_schedules[idx];
        updated.start_date = start_date;
        updated.end_date = end_date;
        updated.default_project_batch = default_batch;
        updated.transportation = transportation;
        updated.general_purpose = general_purpose;
        updated.general_remarks = payload.general_remarks.trim().to_string();
        updated.status = next_status;
        updated.itinerary_items = itinerary_items;
        updated.updated_at = now_str;

        let result = updated.clone();
        let pending = prepare_field_travel_persist(&app);
        (result, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(result)).into_response()
}

fn compute_amendment_changes(old: &FieldTravelSchedule, new: &FieldTravelSchedule) -> Vec<String> {
    let mut changes = Vec::new();
    if old.start_date != new.start_date {
        changes.push(format!("Start Date: {} -> {}", old.start_date, new.start_date));
    }
    if old.end_date != new.end_date {
        changes.push(format!("End Date: {} -> {}", old.end_date, new.end_date));
    }
    if old.default_project_batch != new.default_project_batch {
        changes.push(format!(
            "Default Project Batch: {} -> {}",
            old.default_project_batch, new.default_project_batch
        ));
    }
    if old.transportation != new.transportation {
        changes.push(format!(
            "Transportation: {} -> {}",
            old.transportation, new.transportation
        ));
    }
    if old.general_purpose != new.general_purpose {
        changes.push(format!(
            "General Purpose updated ('{}' -> '{}')",
            old.general_purpose, new.general_purpose
        ));
    }
    if old.general_remarks != new.general_remarks {
        changes.push("General Remarks updated".to_string());
    }

    let old_by_id: HashMap<&str, &FieldVisitItineraryItem> = old
        .itinerary_items
        .iter()
        .map(|i| (i.itinerary_id.as_str(), i))
        .collect();
    let new_by_id: HashMap<&str, &FieldVisitItineraryItem> = new
        .itinerary_items
        .iter()
        .map(|i| (i.itinerary_id.as_str(), i))
        .collect();

    for item in &new.itinerary_items {
        if let Some(prev) = old_by_id.get(item.itinerary_id.as_str()) {
            let mut row_diffs = Vec::new();
            if prev.visit_date != item.visit_date {
                row_diffs.push(format!("Date {} -> {}", prev.visit_date, item.visit_date));
            }
            if prev.start_time != item.start_time || prev.end_time != item.end_time {
                row_diffs.push(format!(
                    "Time {}-{} -> {}-{}",
                    prev.start_time, prev.end_time, item.start_time, item.end_time
                ));
            }
            if prev.barangay != item.barangay {
                row_diffs.push(format!("Barangay {} -> {}", prev.barangay, item.barangay));
            }
            if prev.project_batch != item.project_batch {
                row_diffs.push(format!("Batch {} -> {}", prev.project_batch, item.project_batch));
            }
            if prev.is_overnight != item.is_overnight {
                row_diffs.push(format!(
                    "Overnight {} -> {}",
                    if prev.is_overnight { "Yes" } else { "No" },
                    if item.is_overnight { "Yes" } else { "No" }
                ));
            }
            if prev.planned_activities != item.planned_activities {
                row_diffs.push("Planned Activities updated".to_string());
            }
            if prev.remarks != item.remarks {
                row_diffs.push("Remarks updated".to_string());
            }
            if !row_diffs.is_empty() {
                changes.push(format!(
                    "Modified stop ({} · {}): {}",
                    item.visit_date,
                    item.barangay,
                    row_diffs.join("; ")
                ));
            }
        } else {
            changes.push(format!(
                "Added stop: {} {}-{} at {} ({})",
                item.visit_date, item.start_time, item.end_time, item.barangay, item.project_batch
            ));
        }
    }

    for prev in &old.itinerary_items {
        if !new_by_id.contains_key(prev.itinerary_id.as_str()) {
            changes.push(format!(
                "Removed stop: {} {}-{} at {}",
                prev.visit_date, prev.start_time, prev.end_time, prev.barangay
            ));
        }
    }

    if changes.is_empty() {
        changes.push("Schedule reaffirmed under formal amendment log.".to_string());
    }
    changes
}

async fn amend_travel_schedule(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<AmendTravelPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-travels"]) {
        return err.into_response();
    }
    let (candidate, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor = &auth.0;

        let reason = payload.reason.trim().to_string();
        if reason.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "AMENDMENT_REASON_REQUIRED",
                    "message": "An explicit Amendment Reason is required to amend this schedule."
                })),
            )
                .into_response();
        }

        let Some(idx) = app
            .travel_schedules
            .iter()
            .position(|s| s.id == id || s.travel_id.eq_ignore_ascii_case(&id))
        else {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "NOT_FOUND", "message": "Travel schedule not found." })),
        )
            .into_response();
    };

    let existing = app.travel_schedules[idx].clone();
    if !actor.is_admin && !existing.coordinator_username.eq_ignore_ascii_case(&actor.username) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "You can only amend your own travel schedules."
            })),
        )
            .into_response();
    }

    if existing.status == "Cancelled" {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "CANCELLED_SCHEDULE",
                "message": "Cancelled schedules cannot be amended."
            })),
        )
            .into_response();
    }

    if existing.status == "Draft" {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "DRAFT_USE_EDIT",
                "message": "Draft schedules can be edited directly without filing an amendment."
            })),
        )
            .into_response();
    }

    if let Some(approved_req) = app.travel_requests.iter().find(|r| {
        r.status == "Approved"
            && (r
                .travel_id
                .as_deref()
                .map(|tid| tid.eq_ignore_ascii_case(&existing.travel_id))
                .unwrap_or(false)
                || existing
                    .linked_allowance_request_id
                    .as_deref()
                    .map(|rid| rid.eq_ignore_ascii_case(&r.id))
                    .unwrap_or(false))
    }) {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "APPROVED_ALLOWANCE_LOCKED",
                "message": format!(
                    "Cannot amend schedule '{}' because linked Travel Allowance Request '{}' is already Approved.",
                    existing.travel_id, approved_req.id
                )
            })),
        )
            .into_response();
    }

    let (start_date, end_date, default_batch, transportation, general_purpose, itinerary_items) =
        match validate_travel_header_and_itinerary(
            &app,
            &existing.travel_id,
            &payload.start_date,
            &payload.end_date,
            &payload.default_project_batch,
            &payload.transportation,
            &payload.general_purpose,
            &payload.itinerary_items,
            false,
        ) {
            Ok(v) => v,
            Err(err) => return err.into_response(),
        };

    let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
    let mut candidate = existing.clone();
    candidate.start_date = start_date;
    candidate.end_date = end_date;
    candidate.default_project_batch = default_batch;
    candidate.transportation = transportation;
    candidate.general_purpose = general_purpose;
    candidate.general_remarks = payload.general_remarks.trim().to_string();
    candidate.itinerary_items = itinerary_items;
    candidate.status = "Amended".to_string();
    candidate.updated_at = now_str.clone();

    let changes = compute_amendment_changes(&existing, &candidate);
    let reason_copy = reason.clone();
    let log_entry = TravelAmendmentLog {
        id: format!("AMD-{}-{}", existing.travel_id, existing.amendment_logs.len() + 1),
        amended_at: now_str.clone(),
        amended_by: actor.name.clone(),
        reason,
        changes,
    };
    candidate.amendment_logs.insert(0, log_entry);

    // Precompute any linked active SBU-TA re-syncs before mutating state
    let mut seen_bgy: Vec<String> = Vec::new();
    for item in &candidate.itinerary_items {
        let b = item.barangay.trim();
        if !b.is_empty() && !seen_bgy.iter().any(|x| x.eq_ignore_ascii_case(b)) {
            seen_bgy.push(b.to_string());
        }
    }
    let synced_destination = if seen_bgy.is_empty() {
        "Field Coverage Area".to_string()
    } else {
        seen_bgy.join("; ")
    };

    let linked_indices: Vec<usize> = app
        .travel_requests
        .iter()
        .enumerate()
        .filter_map(|(i, r)| {
            let matches_tr = r
                .travel_id
                .as_deref()
                .map(|tid| tid.eq_ignore_ascii_case(&existing.travel_id))
                .unwrap_or(false)
                || existing
                    .linked_allowance_request_id
                    .as_deref()
                    .map(|rid| rid.eq_ignore_ascii_case(&r.id))
                    .unwrap_or(false);
            if matches_tr && r.status != "Cancelled" && r.status != "Approved" {
                Some(i)
            } else {
                None
            }
        })
        .collect();

    let mut resynced_requests: Vec<(usize, TravelAllowanceRequest)> = Vec::new();
    for ta_idx in linked_indices {
        let old_ta = app.travel_requests[ta_idx].clone();
        let existing_overrides: Vec<DailyAllowanceInput> = old_ta
            .daily_allowances
            .iter()
            .map(|d| DailyAllowanceInput {
                visit_date: d.visit_date.clone(),
                requested_amount: d.requested_amount,
                remarks: d.remarks.clone(),
            })
            .collect();
        let new_daily = match build_daily_allowances_from_schedule(
            &old_ta.id,
            &candidate,
            &app.allowance_rate_config,
            old_ta.via_gensan,
            &existing_overrides,
        ) {
            Ok(rows) => rows,
            Err(err) => return err.into_response(),
        };
        let new_daily_total =
            round_currency(new_daily.iter().map(|d| d.requested_amount).sum());
        let new_grand_total =
            round_currency(new_daily_total + old_ta.incidental_fund.requested_amount);

        let mut synced = old_ta.clone();
        synced.departure_date = candidate.start_date.clone();
        synced.return_date = candidate.end_date.clone();
        synced.purpose = candidate.general_purpose.clone();
        synced.project_batch = Some(candidate.default_project_batch.clone());
        synced.transportation = Some(candidate.transportation.clone());
        synced.destination = synced_destination.clone();
        synced.schedule_snapshot = Some(candidate.clone());
        synced.daily_allowances = new_daily;
        synced.daily_allowance_total = new_daily_total;
        synced.grand_total = new_grand_total;
        synced.amount = new_grand_total;
        synced.updated_at = now_str.clone();

        let prev_status = old_ta.status.clone();
        let needs_resubmit = prev_status == "For Approval" || prev_status == "Resubmitted";
        let (log_action, next_status, log_remarks) = if needs_resubmit {
            (
                "Schedule Amended — Returned for Revision".to_string(),
                "Returned for Revision".to_string(),
                format!(
                    "Linked schedule {} was amended ({}). Daily allowances were re-synced; coordinator must review and resubmit before approval.",
                    candidate.travel_id, reason_copy
                ),
            )
        } else {
            (
                "Schedule Amended — Re-synced".to_string(),
                prev_status.clone(),
                format!(
                    "Linked schedule {} was amended ({}). Daily allowances were re-synced to the updated itinerary.",
                    candidate.travel_id, reason_copy
                ),
            )
        };
        synced.status = next_status.clone();
        synced.approval_logs.insert(
            0,
            TravelApprovalLogEntry {
                id: format!("ALOG-{}-{}", synced.id, synced.approval_logs.len() + 1),
                ta_id: synced.id.clone(),
                version: synced.version,
                action: log_action,
                from_status: prev_status,
                to_status: next_status,
                actor_username: actor.username.clone(),
                actor_name: actor.name.clone(),
                remarks: log_remarks,
                timestamp: now_str.clone(),
            },
        );
        resynced_requests.push((ta_idx, synced));
    }

        app.travel_schedules[idx] = candidate.clone();
        for (ta_idx, synced) in resynced_requests {
            app.travel_requests[ta_idx] = synced;
        }
        let pending = prepare_field_travel_persist(&app);
        (candidate, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(candidate)).into_response()
}

async fn cancel_travel_schedule(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<CancelTravelPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-travels"]) {
        return err.into_response();
    }
    let (result, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor = &auth.0;

        let Some(idx) = app
            .travel_schedules
            .iter()
            .position(|s| s.id == id || s.travel_id.eq_ignore_ascii_case(&id))
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "NOT_FOUND", "message": "Travel schedule not found." })),
            )
                .into_response();
        };

        if !actor.is_admin && !app.travel_schedules[idx].coordinator_username.eq_ignore_ascii_case(&actor.username) {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "You can only cancel your own travel schedules."
                })),
            )
                .into_response();
        }

        if app.travel_schedules[idx].status == "Cancelled" {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "ALREADY_CANCELLED",
                    "message": "This travel schedule is already cancelled."
                })),
            )
                .into_response();
        }

        if app.travel_schedules[idx].status == "Linked to Travel Allowance Request"
            || app.travel_schedules[idx].linked_allowance_request_id.is_some()
        {
            let linked_ref = app.travel_schedules[idx]
                .linked_allowance_request_id
                .clone()
                .unwrap_or_else(|| "a Travel Allowance Request".to_string());
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "LINKED_ALLOWANCE_ACTIVE",
                    "message": format!(
                        "Cannot cancel schedule while linked to {}. Cancel or unlink the allowance request first.",
                        linked_ref
                    )
                })),
            )
                .into_response();
        }

        let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
        let sched = &mut app.travel_schedules[idx];
        sched.status = "Cancelled".to_string();
        sched.cancellation_reason = payload
            .reason
            .map(|r| r.trim().to_string())
            .filter(|r| !r.is_empty());
        sched.updated_at = now_str;

        let result = sched.clone();
        let pending = prepare_field_travel_persist(&app);
        (result, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(result)).into_response()
}

async fn delete_travel_schedule(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-travels"]) {
        return err.into_response();
    }
    let (deleted_id, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor = &auth.0;

        if let Err(err) = verify_admin_delete_password(&app, actor, &headers, &body) {
            return err.into_response();
        }

        let Some(idx) = app
            .travel_schedules
            .iter()
            .position(|s| s.id == id || s.travel_id.eq_ignore_ascii_case(&id))
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Travel schedule not found."
                })),
            )
                .into_response();
        };

        let existing = app.travel_schedules[idx].clone();
        let is_owner = existing.coordinator_username.eq_ignore_ascii_case(&actor.username)
            || existing.coordinator_id == actor.id;
        if !actor.is_admin && !is_owner {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "You can only delete your own travel schedules."
                })),
            )
                .into_response();
        }

        let active_linked_ta = app
            .travel_requests
            .iter()
            .find(|r| {
                r.status != "Cancelled"
                    && (r
                        .travel_id
                        .as_deref()
                        .map(|tid| tid.eq_ignore_ascii_case(&existing.travel_id))
                        .unwrap_or(false)
                        || existing
                            .linked_allowance_request_id
                            .as_deref()
                            .map(|rid| rid.eq_ignore_ascii_case(&r.id))
                            .unwrap_or(false))
            })
            .map(|r| r.id.clone());

        if existing.status == "Linked to Travel Allowance Request" || active_linked_ta.is_some() {
            let linked_ref = active_linked_ta
                .or(existing.linked_allowance_request_id)
                .unwrap_or_else(|| "a Travel Allowance Request".to_string());
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "LINKED_ALLOWANCE_ACTIVE",
                    "message": format!(
                        "Cannot delete travel schedule '{}' while linked to {}. Delete or cancel the linked allowance request first.",
                        existing.travel_id, linked_ref
                    )
                })),
            )
                .into_response();
        }

        app.travel_schedules.remove(idx);
        // Do NOT decrement travel_sequence_counters so SBU-TR-YYYY-XXXX numbers are never reused.
        let pending = prepare_field_travel_persist(&app);
        (existing.travel_id, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (
        StatusCode::OK,
        Json(serde_json::json!({
            "deleted": true,
            "id": deleted_id
        })),
    )
        .into_response()
}

fn link_schedule_to_new_allowance_request(
    app: &mut AppState,
    schedule_idx: usize,
    amount: f64,
    remarks: Option<String>,
) -> Result<(FieldTravelSchedule, TravelAllowanceRequest), (StatusCode, Json<serde_json::Value>)> {
    if amount <= 0.0 || !amount.is_finite() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Allowance request amount must be greater than zero."
            })),
        ));
    }

    let sched = app.travel_schedules[schedule_idx].clone();
    if sched.status != "Saved - Awaiting Travel Allowance Request" {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "INELIGIBLE_TRAVEL_STATUS",
                "message": format!(
                    "Cannot link Travel Schedule '{}': status is '{}'. Only schedules with status 'Saved - Awaiting Travel Allowance Request' can be linked.",
                    sched.travel_id, sched.status
                )
            })),
        ));
    }

    if sched.linked_allowance_request_id.is_some() {
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "ALREADY_LINKED",
                "message": format!("Travel Schedule '{}' is already linked to an allowance request.", sched.travel_id)
            })),
        ));
    }

    let year = chrono::Local::now().format("%Y").to_string().parse::<u32>().unwrap_or(2026);
    let ta_id = next_travel_allowance_number(app, year);

    let mut seen_bgy = Vec::new();
    for item in &sched.itinerary_items {
        if !seen_bgy.iter().any(|b: &String| b.eq_ignore_ascii_case(&item.barangay)) {
            seen_bgy.push(item.barangay.clone());
        }
    }
    let destination = if seen_bgy.is_empty() {
        "Field Coverage Area".to_string()
    } else {
        seen_bgy.join("; ")
    };

    let daily_allowances = build_daily_allowances_from_schedule(
        &ta_id,
        &sched,
        &app.allowance_rate_config,
        false,
        &[],
    )?;
    let daily_allowance_total = round_currency(
        daily_allowances.iter().map(|d| d.requested_amount).sum(),
    );
    let final_total = if amount > 0.0 { round_currency(amount) } else { daily_allowance_total };

    let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
    let clean_remarks = remarks.map(|r| r.trim().to_string()).filter(|r| !r.is_empty());
    let new_request = TravelAllowanceRequest {
        id: ta_id.clone(),
        ta_id: ta_id.clone(),
        travel_id: Some(sched.travel_id.clone()),
        coordinator_id: sched.coordinator_id.clone(),
        coordinator_username: sched.coordinator_username.clone(),
        coordinator_name: sched.coordinator_name.clone(),
        personnel: sched.coordinator_name.clone(),
        destination,
        departure_date: sched.start_date.clone(),
        return_date: sched.end_date.clone(),
        purpose: sched.general_purpose.clone(),
        project_batch: Some(sched.default_project_batch.clone()),
        transportation: Some(sched.transportation.clone()),
        remarks: clean_remarks.clone(),
        via_gensan: false,
        route_details: String::new(),
        other_travel_details: clean_remarks.unwrap_or_default(),
        schedule_snapshot: Some(sched.clone()),
        daily_allowances,
        daily_allowance_total,
        incidental_fund: IncidentalFundRequest::default(),
        grand_total: final_total,
        amount: final_total,
        status: "For Approval".to_string(),
        version: 1,
        approval_logs: vec![TravelApprovalLogEntry {
            id: format!("ALOG-{}-1", ta_id),
            ta_id: ta_id.clone(),
            version: 1,
            action: "Submitted".to_string(),
            from_status: "New".to_string(),
            to_status: "For Approval".to_string(),
            actor_username: sched.coordinator_username.clone(),
            actor_name: sched.coordinator_name.clone(),
            remarks: "Submitted via quick schedule link.".to_string(),
            timestamp: now_str.clone(),
        }],
        created_by_id: sched.coordinator_id.clone(),
        created_by_username: sched.coordinator_username.clone(),
        created_by_name: sched.coordinator_name.clone(),
        created_at: now_str.clone(),
        updated_at: now_str.clone(),
        submitted_at: Some(now_str.clone()),
        approved_at: None,
        approved_by: None,
        reviewed_by: None,
    };

    app.travel_requests.insert(0, new_request.clone());
    let updated_sched = &mut app.travel_schedules[schedule_idx];
    updated_sched.status = "Linked to Travel Allowance Request".to_string();
    updated_sched.linked_allowance_request_id = Some(ta_id);
    updated_sched.updated_at = now_str;

    let sched_out = updated_sched.clone();
    Ok((sched_out, new_request))
}

async fn create_allowance_request_from_travel(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<CreateAllowanceFromTravelPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-travels"]) {
        return err.into_response();
    }
    let ((schedule, allowance_request), pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor = &auth.0;

        let Some(idx) = app
            .travel_schedules
            .iter()
            .position(|s| s.id == id || s.travel_id.eq_ignore_ascii_case(&id))
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "NOT_FOUND", "message": "Travel schedule not found." })),
            )
                .into_response();
        };

        if !actor.is_admin && !app.travel_schedules[idx].coordinator_username.eq_ignore_ascii_case(&actor.username) {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "You can only link your own travel schedules."
                })),
            )
                .into_response();
        }

        match link_schedule_to_new_allowance_request(&mut app, idx, payload.amount, payload.remarks) {
            Ok((schedule, allowance_request)) => (
                (schedule, allowance_request),
                prepare_field_travel_persist(&app),
            ),
            Err(err) => return err.into_response(),
        }
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (
        StatusCode::CREATED,
        Json(serde_json::json!({
            "schedule": schedule,
            "allowance_request": allowance_request
        })),
    )
        .into_response()
}

async fn list_barangay_visits(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-barangay", "tech-alerts"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let mut visits = app.barangay_visits.clone();
    visits.sort_by(|a, b| {
        b.visit_date
            .cmp(&a.visit_date)
            .then_with(|| b.created_at.cmp(&a.created_at))
            .then_with(|| b.id.cmp(&a.id))
    });
    Json(visits).into_response()
}

#[derive(Clone, Deserialize)]
struct BarangayVisitPayload {
    barangay: String,
    #[serde(default)]
    visit_date: Option<String>,
    remarks: String,
}

fn resolve_admin_barangay(app: &AppState, input: &str) -> Result<(String, String), (StatusCode, Json<serde_json::Value>)> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Barangay selection is required."
            })),
        ));
    }

    let Some(found) = app
        .barangays_list
        .iter()
        .find(|b| b.name.eq_ignore_ascii_case(trimmed))
    else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_BARANGAY",
                "message": format!("Barangay '{}' does not exist in the Admin Barangays directory.", trimmed)
            })),
        ));
    };

    Ok((
        found.name.clone(),
        found.municipality.clone().unwrap_or_else(|| "Davao del Sur / Occidental".to_string()),
    ))
}

async fn create_barangay_visit(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<BarangayVisitPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("tech-barangay", "tech-barangay-edit") {
        return err.into_response();
    }
    let (new_visit, pending_visits) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor_name = auth.0.name.clone();

        let (barangay, municipality) = match resolve_admin_barangay(&app, &payload.barangay) {
            Ok(res) => res,
            Err(err) => return err.into_response(),
        };

        let remarks = payload.remarks.trim();
        if remarks.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "Remarks are required when logging a barangay visit."
                })),
            )
                .into_response();
        }

        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let visit_date = payload
            .visit_date
            .as_deref()
            .map(str::trim)
            .filter(|d| !d.is_empty())
            .unwrap_or(&today)
            .to_string();

        let next_num = app
            .barangay_visits
            .iter()
            .filter_map(|v| v.id.rsplit('-').next()?.parse::<usize>().ok())
            .max()
            .unwrap_or(0)
            + 1;
        let id = format!("VISIT-{:03}", next_num.max(app.barangay_visits.len() + 1));
        let created_at = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();

        let new_visit = BarangayVisit {
            id,
            barangay,
            municipality,
            visit_date,
            remarks: remarks.to_string(),
            encoded_by: actor_name,
            created_at,
        };

        app.barangay_visits.insert(0, new_visit.clone());
        let pending = prepare_barangay_visits_persist(&app);
        (new_visit, pending)
    };

    if let Err(err_resp) = persist_pending(pending_visits).await {
        return err_resp.into_response();
    }
    (StatusCode::CREATED, Json(new_visit)).into_response()
}

async fn update_barangay_visit(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<BarangayVisitPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_admin() {
        return err.into_response();
    }
    let (updated, pending_visits) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let (barangay, municipality) = match resolve_admin_barangay(&app, &payload.barangay) {
            Ok(res) => res,
            Err(err) => return err.into_response(),
        };

        let remarks = payload.remarks.trim();
        if remarks.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "Remarks cannot be empty."
                })),
            )
                .into_response();
        }

        let visit_date = payload
            .visit_date
            .as_deref()
            .map(str::trim)
            .filter(|d| !d.is_empty())
            .map(str::to_string);

        let Some(visit) = app.barangay_visits.iter_mut().find(|v| v.id == id) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Barangay visit record not found." })),
            )
                .into_response();
        };

        visit.barangay = barangay;
        visit.municipality = municipality;
        if let Some(date) = visit_date {
            visit.visit_date = date;
        }
        visit.remarks = remarks.to_string();
        let updated = visit.clone();
        let pending = prepare_barangay_visits_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_visits).await {
        return err_resp.into_response();
    }
    Json(updated).into_response()
}

async fn delete_barangay_visit(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    let pending_visits = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        if let Err(err) = verify_admin_delete_password(&app, &auth.0, &headers, &body) {
            return err.into_response();
        }

        let Some(pos) = app.barangay_visits.iter().position(|v| v.id == id) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Barangay visit record not found." })),
            )
                .into_response();
        };

        app.barangay_visits.remove(pos);
        prepare_barangay_visits_persist(&app)
    };

    if let Err(err_resp) = persist_pending(pending_visits).await {
        return err_resp.into_response();
    }
    StatusCode::NO_CONTENT.into_response()
}

async fn list_mco_accounts(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-tagging"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Json(app.mco_accounts.clone()).into_response()
}

#[derive(Deserialize)]
struct ToggleAccountTagPayload {
    status: String, // "Active" or "Dormant"
}

async fn toggle_mco_account_tag(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<ToggleAccountTagPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("tech-tagging", "tech-tagging-edit") {
        return err.into_response();
    }
    let result = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        if let Some(acc) = app.mco_accounts.iter_mut().find(|a| a.id == id) {
            acc.status = payload.status;
            let updated = acc.clone();
            let pending = prepare_mco_accounts_persist(&app);
            Some((updated, pending))
        } else {
            None
        }
    };
    if let Some((updated, pending)) = result {
        if let Err(err_resp) = persist_pending(pending).await {
            return err_resp.into_response();
        }
        return (StatusCode::OK, Json(updated)).into_response();
    }
    (StatusCode::NOT_FOUND, "Account not found").into_response()
}

// ==========================================
// Account Status Tagging (vw_account_status)
// ==========================================

fn is_valid_account_status_period(period: &str) -> bool {
    let bytes = period.as_bytes();
    if bytes.len() != 7 || bytes[4] != b'-' {
        return false;
    }
    if !bytes[0..4].iter().all(|b| b.is_ascii_digit()) || !bytes[5..7].iter().all(|b| b.is_ascii_digit()) {
        return false;
    }
    let month: u32 = period[5..7].parse().unwrap_or(0);
    (1..=12).contains(&month)
}

fn sorted_account_status_periods(snapshots: &HashMap<String, AccountStatusSnapshot>) -> Vec<String> {
    let mut periods: Vec<String> = snapshots.keys().cloned().collect();
    periods.sort();
    periods
}

fn build_snapshot_view(snap: &AccountStatusSnapshot) -> AccountStatusSnapshotView {
    AccountStatusSnapshotView {
        period: snap.period.clone(),
        file_name: snap.file_name.clone(),
        uploaded_at: snap.uploaded_at.clone(),
        uploaded_by: snap.uploaded_by.clone(),
        summary_counts: compute_account_status_summary(&snap.records),
        records: snap.records.clone(),
    }
}

fn build_snapshots_summary(
    snapshots: &HashMap<String, AccountStatusSnapshot>,
) -> Vec<AccountStatusSnapshotSummaryItem> {
    let mut items: Vec<AccountStatusSnapshotSummaryItem> = snapshots
        .values()
        .map(|snap| {
            let counts = compute_account_status_summary(&snap.records);
            AccountStatusSnapshotSummaryItem {
                period: snap.period.clone(),
                file_name: snap.file_name.clone(),
                uploaded_at: snap.uploaded_at.clone(),
                uploaded_by: snap.uploaded_by.clone(),
                total_accounts: counts.total,
                active_count: counts.active,
                expired_count: counts.expired,
                dormant_count: counts.dormant,
                never_loaded_count: counts.never_loaded,
            }
        })
        .collect();
    items.sort_by(|a, b| b.period.cmp(&a.period));
    items
}

fn prepare_account_status_json_only(
    app: &AppState,
) -> Option<(PathBuf, AccountStatusSnapshotsStore)> {
    app.account_status_store_path.as_ref().map(|path| {
        (
            path.clone(),
            AccountStatusSnapshotsStore {
                snapshots: app.account_status_snapshots.clone(),
            },
        )
    })
}

fn prepare_account_status_upsert_persist(
    app: &AppState,
    snapshot: AccountStatusSnapshot,
) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.account_status_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::AccountStatusUpsert {
        pool: app.db_pool.clone(),
        json: prepare_account_status_json_only(app),
        snapshot,
    })
}

fn prepare_account_status_record_persist(
    app: &AppState,
    period: String,
    record: AccountStatusRecord,
) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.account_status_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::AccountStatusRecordUpdate {
        pool: app.db_pool.clone(),
        json: prepare_account_status_json_only(app),
        period,
        record,
    })
}

fn prepare_account_status_delete_persist(app: &AppState, period: String) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.account_status_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::AccountStatusDelete {
        pool: app.db_pool.clone(),
        json: prepare_account_status_json_only(app),
        period,
    })
}

fn load_account_status_store(app: &mut AppState, path: &PathBuf) {
    app.account_status_store_path = Some(path.clone());
    if !path.exists() {
        return;
    }
    let Ok(raw) = std::fs::read_to_string(path) else {
        return;
    };

    if let Ok(store) = serde_json::from_str::<AccountStatusSnapshotsStore>(&raw) {
        app.account_status_snapshots = store.snapshots;
        return;
    }

    // Automatically migrate legacy flat account_status_store.json into "2026-11"
    if let Ok(legacy) = serde_json::from_str::<LegacyAccountStatusStoreSnapshot>(&raw) {
        if !legacy.records.is_empty()
            || legacy.last_uploaded_at.is_some()
            || legacy.last_filename.is_some()
        {
            let period = "2026-11".to_string();
            app.account_status_snapshots.insert(
                period.clone(),
                AccountStatusSnapshot {
                    period,
                    file_name: legacy.last_filename,
                    uploaded_at: legacy.last_uploaded_at,
                    uploaded_by: legacy.uploaded_by,
                    records: legacy.records,
                },
            );
            if let Some((store_path, snapshot)) = prepare_account_status_json_only(app) {
                if let Err(err) = storage::atomic_write_json_sync(&store_path, &snapshot) {
                    eprintln!("[storage] {}", err);
                }
            }
        }
    }
}

fn compute_account_status_summary(records: &[AccountStatusRecord]) -> AccountStatusSummaryCounts {
    excel_parser::compute_account_status_summary_from_statuses(
        records.iter().map(|r| r.account_status.as_str()),
    )
}

fn normalize_optional_text(val: Option<String>) -> Option<String> {
    val.and_then(|s| {
        let trimmed = s.trim().to_string();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        }
    })
}

async fn get_account_status(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Query(query): Query<AccountStatusQuery>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-tagging"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());

    let requested_period = query
        .period
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());

    if let Some(ref p) = requested_period {
        if !is_valid_account_status_period(p) {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": format!("Invalid period '{}'. Expected YYYY-MM format.", p)
                })),
            )
                .into_response();
        }
    }

    let periods = sorted_account_status_periods(&app.account_status_snapshots);
    let selected_period = requested_period.or_else(|| periods.last().cloned());

    let snapshot = selected_period
        .as_ref()
        .and_then(|p| app.account_status_snapshots.get(p))
        .map(build_snapshot_view);

    let previous_snapshot = selected_period
        .as_ref()
        .and_then(|sel| periods.iter().rev().find(|p| p.as_str() < sel.as_str()))
        .and_then(|p| app.account_status_snapshots.get(p))
        .map(build_snapshot_view);

    let snapshots_summary = build_snapshots_summary(&app.account_status_snapshots);

    Json(AccountStatusListResponse {
        periods,
        selected_period,
        snapshot,
        previous_snapshot,
        snapshots_summary,
    })
    .into_response()
}

async fn parse_account_status_excel(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    headers: HeaderMap,
    req: Request,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("tech-tagging", "tech-tagging-edit") {
        return err.into_response();
    }

    let content_type = headers
        .get(axum::http::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_lowercase();

    if !content_type.starts_with("multipart/form-data") {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "Upload an Excel workbook (.xlsx or .xls) via multipart/form-data."
            })),
        )
            .into_response();
    }

    let mut multipart = match Multipart::from_request(req, &()).await {
        Ok(m) => m,
        Err(err) => {
            eprintln!("[account_status::parse] Invalid multipart upload: {}", err);
            let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                StatusCode::PAYLOAD_TOO_LARGE
            } else {
                StatusCode::BAD_REQUEST
            };
            let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                "Uploaded Excel file exceeds the 15 MB maximum upload size."
            } else {
                "Invalid multipart Excel upload request."
            };
            return (status, Json(serde_json::json!({ "error": msg }))).into_response();
        }
    };

    let mut filename = String::from("vw_account_status.xlsx");
    let mut file_bytes: Option<Vec<u8>> = None;

    loop {
        let field = match multipart.next_field().await {
            Ok(Some(f)) => f,
            Ok(None) => break,
            Err(err) => {
                eprintln!("[account_status::parse] Multipart stream failed: {}", err);
                let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                    StatusCode::PAYLOAD_TOO_LARGE
                } else {
                    StatusCode::BAD_REQUEST
                };
                let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                    "Uploaded Excel file exceeds the 15 MB maximum upload size."
                } else {
                    "Failed to read multipart Excel upload."
                };
                return (status, Json(serde_json::json!({ "error": msg }))).into_response();
            }
        };
        let field_name = field.name().unwrap_or("").to_string();
        if field_name == "file" || field_name == "xlsx" || field_name == "workbook" {
            if let Some(fname) = field.file_name() {
                filename = excel_parser::sanitize_upload_filename(fname, "vw_account_status.xlsx");
            }
            match field.bytes().await {
                Ok(b) if !b.is_empty() => {
                    file_bytes = Some(b.to_vec());
                }
                Ok(_) => {}
                Err(err) => {
                    eprintln!("[account_status::parse] Multipart byte read failed: {}", err);
                    let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                        StatusCode::PAYLOAD_TOO_LARGE
                    } else {
                        StatusCode::BAD_REQUEST
                    };
                    let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                        "Uploaded Excel file exceeds the 15 MB maximum upload size."
                    } else {
                        "Failed to read uploaded Excel file bytes."
                    };
                    return (status, Json(serde_json::json!({ "error": msg }))).into_response();
                }
            }
        }
    }

    let Some(bytes) = file_bytes else {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "No Excel file was included in the upload." })),
        )
            .into_response();
    };

    let lower_name = filename.to_lowercase();
    if !lower_name.ends_with(".xlsx") && !lower_name.ends_with(".xls") {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Only Excel (.xlsx or .xls) workbooks are supported." })),
        )
            .into_response();
    }

    let parse_name = filename.clone();
    let parsed = match tokio::task::spawn_blocking(move || {
        excel_parser::parse_account_status_workbook(&bytes, &parse_name)
    })
    .await
    {
        Ok(Ok(p)) => p,
        Ok(Err(err)) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": err })),
            )
                .into_response();
        }
        Err(err) => {
            eprintln!("[account_status::parse] spawn_blocking failed: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": "Failed to process uploaded Excel workbook." })),
            )
                .into_response();
        }
    };

    let override_conflicts_by_period = {
        let app = state.read().unwrap_or_else(|e| e.into_inner());
        let parsed_codes: std::collections::HashSet<String> = parsed
            .rows
            .iter()
            .map(|r| r.user_code.to_ascii_uppercase())
            .collect();
        let mut map = HashMap::new();
        for (period, snap) in &app.account_status_snapshots {
            let count = snap
                .records
                .iter()
                .filter(|r| r.is_manual_override && parsed_codes.contains(&r.user_code.to_ascii_uppercase()))
                .count();
            if count > 0 {
                map.insert(period.clone(), count);
            }
        }
        map
    };

    Json(AccountStatusParseResponse {
        filename,
        sheet_name: parsed.sheet_name,
        total_rows: parsed.rows.len(),
        summary_counts: parsed.summary_counts,
        override_conflicts_by_period,
        warnings: parsed.warnings,
        rows: parsed.rows,
    })
    .into_response()
}

async fn import_account_status(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<AccountStatusImportPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("tech-tagging", "tech-tagging-edit") {
        return err.into_response();
    }
    if payload.records.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "No account rows provided for import." })),
        )
            .into_response();
    }

    let period = payload
        .period
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| chrono::Local::now().format("%Y-%m").to_string());

    if !is_valid_account_status_period(&period) {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": format!("Invalid reporting period '{}'. Expected YYYY-MM.", period)
            })),
        )
            .into_response();
    }

    let uploaded_by = auth.0.name.clone();
    let now_iso = chrono::Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false);

    // Validate all rows first so partial invalid batches do not corrupt store
    let mut normalized_rows: Vec<(String, AccountStatusImportRow, &'static str)> =
        Vec::with_capacity(payload.records.len());
    for (idx, row) in payload.records.into_iter().enumerate() {
        let code = row.user_code.trim().to_string();
        if code.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": format!("Row {} is missing a valid UserCode.", idx + 1)
                })),
            )
                .into_response();
        }
        let Some(status) = excel_parser::normalize_account_status(&row.account_status) else {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": format!(
                        "Row {} (UserCode '{}') has invalid AccountStatus '{}'. Expected ACTIVE, EXPIRED, DORMANT, or NEVER LOADED.",
                        idx + 1,
                        code,
                        row.account_status
                    )
                })),
            )
                .into_response();
        };
        normalized_rows.push((code, row, status));
    }

    let file_name = normalize_optional_text(payload.file_name)
        .map(|name| excel_parser::sanitize_upload_filename(&name, "vw_account_status.xlsx"));

    let (
        imported_count,
        preserved_override_count,
        summary_counts,
        periods,
        snapshot_view,
        previous_snapshot,
        snapshots_summary,
        pending_store,
    ) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        // Preserve manual overrides from existing snapshot for this period (if replacing)
        let existing_overrides: HashMap<String, AccountStatusRecord> =
            if payload.preserve_manual_overrides {
                app.account_status_snapshots
                    .get(&period)
                    .map(|snap| {
                        snap.records
                            .iter()
                            .filter(|r| r.is_manual_override)
                            .map(|r| (r.user_code.to_ascii_uppercase(), r.clone()))
                            .collect()
                    })
                    .unwrap_or_default()
            } else {
                HashMap::new()
            };

        let mut next_records: Vec<AccountStatusRecord> = Vec::with_capacity(normalized_rows.len());
        let mut index_by_code: HashMap<String, usize> =
            HashMap::with_capacity(normalized_rows.len());
        let mut preserved_override_count: usize = 0;

        for (code, row, status) in normalized_rows {
            let lookup_key = code.to_ascii_uppercase();
            let clean_name = normalize_optional_text(row.user_name);
            let clean_address = normalize_optional_text(row.address);
            let clean_last_payment = normalize_optional_text(row.last_payment_date);
            let clean_expiration = normalize_optional_text(row.expiration_date);

            let record = if let Some(prev) = existing_overrides.get(&lookup_key) {
                preserved_override_count += 1;
                AccountStatusRecord {
                    user_code: code,
                    user_name: clean_name,
                    address: clean_address,
                    account_status: prev.account_status.clone(),
                    last_payment_date: clean_last_payment,
                    expiration_date: clean_expiration,
                    total_load_days: row.total_load_days,
                    payment_count: row.payment_count,
                    days_since_last_payment: row.days_since_last_payment,
                    is_manual_override: true,
                    tag_remarks: prev.tag_remarks.clone(),
                    tagged_by: prev.tagged_by.clone(),
                    tagged_at: prev.tagged_at.clone(),
                    sheet_status: Some(status.to_string()),
                    updated_at: Some(now_iso.clone()),
                }
            } else {
                AccountStatusRecord {
                    user_code: code,
                    user_name: clean_name,
                    address: clean_address,
                    account_status: status.to_string(),
                    last_payment_date: clean_last_payment,
                    expiration_date: clean_expiration,
                    total_load_days: row.total_load_days,
                    payment_count: row.payment_count,
                    days_since_last_payment: row.days_since_last_payment,
                    is_manual_override: false,
                    tag_remarks: None,
                    tagged_by: None,
                    tagged_at: None,
                    sheet_status: Some(status.to_string()),
                    updated_at: Some(now_iso.clone()),
                }
            };

            if let Some(&existing_idx) = index_by_code.get(&lookup_key) {
                next_records[existing_idx] = record;
            } else {
                index_by_code.insert(lookup_key, next_records.len());
                next_records.push(record);
            }
        }

        let imported_count = next_records.len();
        let new_snapshot = AccountStatusSnapshot {
            period: period.clone(),
            file_name: file_name.clone(),
            uploaded_at: Some(now_iso.clone()),
            uploaded_by: Some(uploaded_by.clone()),
            records: next_records,
        };

        app.account_status_snapshots
            .insert(period.clone(), new_snapshot.clone());

        let periods = sorted_account_status_periods(&app.account_status_snapshots);
        let snapshot_view = app
            .account_status_snapshots
            .get(&period)
            .map(build_snapshot_view)
            .unwrap_or_else(|| build_snapshot_view(&new_snapshot));
        let summary_counts = snapshot_view.summary_counts.clone();
        let previous_snapshot = periods
            .iter()
            .rev()
            .find(|p| p.as_str() < period.as_str())
            .and_then(|p| app.account_status_snapshots.get(p))
            .map(build_snapshot_view);

        let snapshots_summary = build_snapshots_summary(&app.account_status_snapshots);
        let persisted_snapshot = app
            .account_status_snapshots
            .get(&period)
            .cloned()
            .unwrap_or_else(|| new_snapshot.clone());
        let pending_store = prepare_account_status_upsert_persist(&app, persisted_snapshot);
        (
            imported_count,
            preserved_override_count,
            summary_counts,
            periods,
            snapshot_view,
            previous_snapshot,
            snapshots_summary,
            pending_store,
        )
    };

    if let Err(err_resp) = persist_pending(pending_store).await {
        return err_resp.into_response();
    }

    Json(AccountStatusImportResponse {
        period,
        file_name,
        uploaded_at: now_iso,
        uploaded_by,
        imported_count,
        preserved_override_count,
        summary_counts,
        periods,
        snapshot: snapshot_view,
        previous_snapshot,
        snapshots_summary,
    })
    .into_response()
}

async fn update_account_status(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path((period, user_code)): Path<(String, String)>,
    Json(payload): Json<UpdateAccountStatusPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("tech-tagging", "tech-tagging-edit") {
        return err.into_response();
    }
    let target_period = period.trim().to_string();
    if !is_valid_account_status_period(&target_period) {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": format!("Invalid reporting period '{}'. Expected YYYY-MM.", target_period)
            })),
        )
            .into_response();
    }

    let Some(normalized_status) = excel_parser::normalize_account_status(&payload.account_status)
    else {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "AccountStatus must be ACTIVE, EXPIRED, DORMANT, or NEVER LOADED."
            })),
        )
            .into_response();
    };

    let (resp_json, pending_store) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor_name = auth.0.name.clone();

        let Some(snap) = app.account_status_snapshots.get_mut(&target_period) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": format!("No account status snapshot found for period '{}'.", target_period)
                })),
            )
                .into_response();
        };

        let target_code = user_code.trim();
        let Some(idx) = snap
            .records
            .iter()
            .position(|r| r.user_code.eq_ignore_ascii_case(target_code))
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": format!("Account '{}' not found in snapshot '{}'.", target_code, target_period)
                })),
            )
                .into_response();
        };

        let now_iso = chrono::Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false);
        {
            let rec = &mut snap.records[idx];
            rec.account_status = normalized_status.to_string();
            rec.is_manual_override = true;
            rec.tag_remarks = normalize_optional_text(payload.tag_remarks);
            rec.tagged_by = Some(actor_name);
            rec.tagged_at = Some(now_iso.clone());
            rec.updated_at = Some(now_iso);
        }

        let updated_record = snap.records[idx].clone();
        let summary_counts = compute_account_status_summary(&snap.records);
        let pending = prepare_account_status_record_persist(
            &app,
            target_period.clone(),
            updated_record.clone(),
        );
        (
            serde_json::json!({
                "period": target_period,
                "record": updated_record,
                "summaryCounts": summary_counts,
            }),
            pending,
        )
    };

    if let Err(err_resp) = persist_pending(pending_store).await {
        return err_resp.into_response();
    }

    Json(resp_json).into_response()
}

async fn delete_account_status_snapshot(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(period): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    let target_period = period.trim().to_string();
    if !is_valid_account_status_period(&target_period) {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": format!("Invalid reporting period '{}'. Expected YYYY-MM.", target_period)
            })),
        )
            .into_response();
    }

    let (resp, pending_store) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        if let Err(err) = verify_admin_delete_password(&app, &auth.0, &headers, &body) {
            return err.into_response();
        }

        if app.account_status_snapshots.remove(&target_period).is_none() {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": format!("No account status snapshot found for period '{}'.", target_period)
                })),
            )
                .into_response();
        }

        let pending = prepare_account_status_delete_persist(&app, target_period.clone());
        let periods = sorted_account_status_periods(&app.account_status_snapshots);
        let snapshots_summary = build_snapshots_summary(&app.account_status_snapshots);

        (
            AccountStatusDeleteResponse {
                deleted_period: target_period,
                periods,
                snapshots_summary,
            },
            pending,
        )
    };

    if let Err(err_resp) = persist_pending(pending_store).await {
        return err_resp.into_response();
    }

    Json(resp).into_response()
}

async fn export_account_status_excel(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<AccountStatusExportPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["tech-tagging"]) {
        return err.into_response();
    }

    let period = payload.period.trim().to_string();
    if !is_valid_account_status_period(&period) {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": format!("Invalid reporting period '{}'. Expected YYYY-MM.", period)
            })),
        )
            .into_response();
    }

    if payload.rows.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "No matching account rows provided for export."
            })),
        )
            .into_response();
    }

    let export_params = {
        let app = state.read().unwrap_or_else(|e| e.into_inner());
        let Some(snap) = app.account_status_snapshots.get(&period) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": format!("No account status snapshot found for period '{}'.", period)
                })),
            )
                .into_response();
        };

        let mut by_code: HashMap<String, &AccountStatusRecord> =
            HashMap::with_capacity(snap.records.len());
        for rec in &snap.records {
            by_code.insert(rec.user_code.to_ascii_uppercase(), rec);
        }

        let mut rows = Vec::with_capacity(payload.rows.len());
        for (user_code, barangay, municipality, movement) in payload.rows {
            if let Some(rec) = by_code.get(&user_code.trim().to_ascii_uppercase()) {
                rows.push(account_export::AccountExportRowInput {
                    record: (*rec).clone(),
                    barangay,
                    municipality,
                    movement,
                });
            }
        }

        if rows.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "None of the requested accounts matched the active snapshot."
                })),
            )
                .into_response();
        }

        account_export::AccountExportParams {
            reporting_period: Some(period.clone()),
            status_filter: if payload.status_filter.trim().is_empty() {
                "ALL".to_string()
            } else {
                payload.status_filter
            },
            movement_filter: if payload.movement_filter.trim().is_empty() {
                "ALL".to_string()
            } else {
                payload.movement_filter
            },
            location_filter_label: payload.location_filter_label,
            search_query: payload.search_query,
            last_uploaded_at: snap.uploaded_at.clone(),
            rows,
        }
    };

    let xlsx_bytes = match tokio::task::spawn_blocking(move || {
        account_export::build_account_status_xlsx(&export_params)
    })
    .await
    {
        Ok(Ok(bytes)) => bytes,
        Ok(Err(err)) => {
            eprintln!("[account_status::export] Excel generation error: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": "Failed to generate Excel workbook." })),
            )
                .into_response();
        }
        Err(err) => {
            eprintln!("[account_status::export] Blocking task error: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": "Failed to generate Excel workbook." })),
            )
                .into_response();
        }
    };

    let today_iso = chrono::Local::now().format("%Y-%m-%d").to_string();
    let filename = format!("vw_account_status_{}_export_{}.xlsx", period, today_iso);
    let disposition = format!("attachment; filename=\"{}\"", filename);

    let mut resp = (StatusCode::OK, xlsx_bytes).into_response();
    let headers = resp.headers_mut();
    headers.insert(
        CONTENT_TYPE,
        HeaderValue::from_static(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ),
    );
    if let Ok(val) = HeaderValue::from_str(&disposition) {
        headers.insert(CONTENT_DISPOSITION, val);
    }
    resp
}

// ==========================================
// Daily Load Collection Ledger
// ==========================================

const VALID_LOAD_PARTICULARS: [&str; 4] = ["Load", "User Cards", "Loan Payment", "Others"];

fn prepare_load_collections_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.load_collections_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::LoadCollections {
        pool: app.db_pool.clone(),
        path: app.load_collections_store_path.clone(),
        items: app.load_collections.clone(),
    })
}

fn load_load_collections_store(app: &mut AppState, path: &PathBuf) {
    load_vec_store(
        &mut app.load_collections,
        &mut app.load_collections_store_path,
        path,
        "load_collections",
    );
}

fn validate_load_collection_payload(
    payload: &LoadCollectionPayload,
) -> Result<&'static str, (StatusCode, Json<serde_json::Value>)> {
    let required = [
        ("Project Batch", payload.project_batch.trim()),
        ("Barangay", payload.barangay.trim()),
        ("Agent Code", payload.agent_code.trim()),
        ("Date Paid", payload.date_paid.trim()),
        ("SI Number", payload.si_number.trim()),
    ];

    for (label, val) in required {
        if val.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": format!("{} is required and cannot be empty.", label)
                })),
            ));
        }
    }

    if chrono::NaiveDate::parse_from_str(payload.date_paid.trim(), "%Y-%m-%d").is_err() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_DATE",
                "message": "Date Paid must be formatted as YYYY-MM-DD."
            })),
        ));
    }

    if !payload.amount.is_finite() || payload.amount <= 0.0 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_AMOUNT",
                "message": "Amount must be greater than zero."
            })),
        ));
    }

    let Some(&normalized_particulars) = VALID_LOAD_PARTICULARS
        .iter()
        .find(|p| p.eq_ignore_ascii_case(payload.particulars.trim()))
    else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_PARTICULARS",
                "message": "Particulars must be Load, User Cards, Loan Payment, or Others."
            })),
        ));
    };

    if normalized_particulars == "Load" && payload.load_reference.trim().is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Load Reference is required when Particulars is Load."
            })),
        ));
    }

    Ok(normalized_particulars)
}

async fn list_load_collections(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["fin-load-collection"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());

    let mut list = app.load_collections.clone();
    list.sort_by(|a, b| b.date_paid.cmp(&a.date_paid).then(b.ref_no.cmp(&a.ref_no)));
    Json(list).into_response()
}

async fn create_load_collection(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<LoadCollectionPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("fin-load-collection", "fin-load-collection-edit") {
        return err.into_response();
    }
    let (record, pending_lc) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let actor_name = auth.0.name.clone();

        let normalized_particulars = match validate_load_collection_payload(&payload) {
            Ok(p) => p,
            Err(err) => return err.into_response(),
        };

        let next_num = app
            .load_collections
            .iter()
            .filter_map(|r| r.ref_no.strip_prefix("LC-").or_else(|| r.id.strip_prefix("LC-"))?.parse::<usize>().ok())
            .max()
            .unwrap_or(0)
            + 1;
        let auto_ref = format!("LC-{:05}", next_num.max(app.load_collections.len() + 1));

        let ref_no = payload
            .ref_no
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&auto_ref)
            .to_string();

        if app
            .load_collections
            .iter()
            .any(|r| r.ref_no.eq_ignore_ascii_case(&ref_no) || r.id.eq_ignore_ascii_case(&ref_no))
        {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "DUPLICATE_REF_NO",
                    "message": format!("Reference number '{}' already exists.", ref_no)
                })),
            )
                .into_response();
        }

        let record = LoadCollectionRecord {
            id: ref_no.clone(),
            ref_no,
            project_batch: payload.project_batch.trim().to_string(),
            barangay: payload.barangay.trim().to_string(),
            agent_code: payload.agent_code.trim().to_string(),
            date_paid: payload.date_paid.trim().to_string(),
            si_number: payload.si_number.trim().to_string(),
            amount: (payload.amount * 100.0).round() / 100.0,
            particulars: normalized_particulars.to_string(),
            remarks: payload.remarks.trim().to_string(),
            load_reference: payload.load_reference.trim().to_string(),
            encoded_by: actor_name,
            created_at: chrono::Local::now().format("%Y-%m-%d %H:%M").to_string(),
        };

        app.load_collections.insert(0, record.clone());
        let pending = prepare_load_collections_persist(&app);
        (record, pending)
    };

    if let Err(err_resp) = persist_pending(pending_lc).await {
        return err_resp.into_response();
    }
    (StatusCode::CREATED, Json(record)).into_response()
}

async fn update_load_collection(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<LoadCollectionPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_subtab_pair("fin-load-collection", "fin-load-collection-edit") {
        return err.into_response();
    }
    let (updated, pending_lc) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let normalized_particulars = match validate_load_collection_payload(&payload) {
            Ok(p) => p,
            Err(err) => return err.into_response(),
        };

        let Some(existing_idx) = app
            .load_collections
            .iter()
            .position(|r| r.id == id || r.ref_no == id)
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Load collection record not found."
                })),
            )
                .into_response();
        };

        if let Some(ref raw_ref) = payload.ref_no {
            let trimmed = raw_ref.trim();
            if !trimmed.is_empty() {
                if app.load_collections.iter().enumerate().any(|(idx, r)| {
                    idx != existing_idx && (r.ref_no.eq_ignore_ascii_case(trimmed) || r.id.eq_ignore_ascii_case(trimmed))
                }) {
                    return (
                        StatusCode::CONFLICT,
                        Json(serde_json::json!({
                            "error": "DUPLICATE_REF_NO",
                            "message": format!("Reference number '{}' already exists.", trimmed)
                        })),
                    )
                        .into_response();
                }
                app.load_collections[existing_idx].ref_no = trimmed.to_string();
            }
        }

        let rec = &mut app.load_collections[existing_idx];
        rec.project_batch = payload.project_batch.trim().to_string();
        rec.barangay = payload.barangay.trim().to_string();
        rec.agent_code = payload.agent_code.trim().to_string();
        rec.date_paid = payload.date_paid.trim().to_string();
        rec.si_number = payload.si_number.trim().to_string();
        rec.amount = (payload.amount * 100.0).round() / 100.0;
        rec.particulars = normalized_particulars.to_string();
        rec.remarks = payload.remarks.trim().to_string();
        rec.load_reference = payload.load_reference.trim().to_string();

        let updated = rec.clone();
        let pending = prepare_load_collections_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_lc).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn delete_load_collection(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    let (removed, pending_lc) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        if let Err(err) = verify_admin_delete_password(&app, &auth.0, &headers, &body) {
            return err.into_response();
        }

        let Some(pos) = app
            .load_collections
            .iter()
            .position(|r| r.id == id || r.ref_no == id)
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Load collection record not found."
                })),
            )
                .into_response();
        };

        let removed = app.load_collections.remove(pos);
        let pending = prepare_load_collections_persist(&app);
        (removed, pending)
    };

    if let Err(err_resp) = persist_pending(pending_lc).await {
        return err_resp.into_response();
    }
    (
        StatusCode::OK,
        Json(serde_json::json!({
            "status": "deleted",
            "id": removed.id,
            "refNo": removed.ref_no
        })),
    )
        .into_response()
}

// ==========================================
// Monthly Financial & Institutional Reports
// ==========================================

fn prepare_monthly_reports_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.monthly_reports_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::MonthlyReports {
        pool: app.db_pool.clone(),
        path: app.monthly_reports_store_path.clone(),
        items: app.monthly_reports.clone(),
    })
}

fn load_monthly_reports_store(app: &mut AppState, path: &PathBuf) {
    app.monthly_reports_store_path = Some(path.clone());
    if !path.exists() {
        return;
    }
    if let Ok(raw) = std::fs::read_to_string(path) {
        if let Ok(mut reports) = serde_json::from_str::<Vec<MonthlyReport>>(&raw) {
            reports.sort_by(|a, b| a.period.cmp(&b.period).then(a.version.cmp(&b.version)));
            for report in &reports {
                sync_report_minutes_to_institutional_docs(&mut app.institutional_docs, report);
            }
            app.monthly_reports = reports;
        }
    }
}

pub(crate) fn sync_report_minutes_to_institutional_docs(
    docs: &mut Vec<InstitutionalDoc>,
    report: &MonthlyReport,
) {
    // Remove previous synced minutes only for the same report id (overwrite keeps the same id,
    // while versioned reports have distinct ids like MR-2025-12-v2)
    docs.retain(|d| d.source_report_id.as_deref() != Some(report.id.as_str()));

    if let Some(ref minutes) = report.meeting_minutes {
        let summary = if minutes.highlights.is_empty() {
            format!(
                "Committee meeting held at {} with {} attendees.",
                minutes.venue,
                minutes.attendees.len()
            )
        } else {
            minutes.highlights.join(" • ")
        };

        docs.push(InstitutionalDoc {
            id: format!("DOC-MR-{}", report.id),
            category: "Minutes".to_string(),
            title: format!("SBU Monthly Committee Meeting — {}", report.label),
            reference_no: format!("MOM-SBU-{}", report.period),
            date: if minutes.date.trim().is_empty() {
                format!("{}-28", report.period)
            } else {
                minutes.date.clone()
            },
            summary,
            status: "Signed & Synced".to_string(),
            download_url: None,
            source_label: Some(format!("Monthly Report ({})", report.label)),
            source_report_id: Some(report.id.clone()),
            venue: Some(minutes.venue.clone()),
            attendees: minutes.attendees.clone(),
            highlights: minutes.highlights.clone(),
            action_items: minutes.action_items.clone(),
        });
    }
}

fn validate_monthly_report(report: &MonthlyReport) -> AccountingValidation {
    const TOL: f64 = 0.01;
    let p = &report.performance;
    let pos = &report.position;

    let eq_liab_sum =
        pos.accounts_payable + pos.sbu_capital + pos.membership_equities + pos.donated_capital;
    let eq_liab_diff = (pos.total_assets - eq_liab_sum).abs();
    let assets_eq_liab_ok = eq_liab_diff <= TOL
        && (pos.total_assets - pos.total_equity_and_liabilities).abs() <= TOL;

    let assets_component_sum = pos.cash_and_equivalents
        + pos.trade_receivables
        + pos.advances_to_officers
        + pos.other_receivables
        + pos.inventory
        + pos.net_ppe
        + pos.other_current_assets;
    let assets_sum_diff = (pos.total_assets - assets_component_sum).abs();
    let assets_sum_ok = assets_sum_diff <= TOL;

    let rev_sum_actual = p.load_income.actual
        + p.processing_fees.actual
        + p.nea_batch1_grant.actual
        + p.nea_batch2_grant.actual;
    let rev_diff_actual = (p.total_revenues.actual - rev_sum_actual).abs();
    let rev_ok = rev_diff_actual <= TOL;

    let opex_sum_actual = p.depreciation.actual
        + p.maintenance.actual
        + p.salaries.actual
        + p.travel.actual
        + p.nea_batch1_expense.actual
        + p.nea_batch2_expense.actual;
    let opex_diff_actual = (p.total_operating_expenses.actual - opex_sum_actual).abs();
    let opex_ok = opex_diff_actual <= TOL;

    let expected_gross_actual = p.total_revenues.actual - p.total_operating_expenses.actual;
    let gross_diff_actual = (p.gross_margin.actual - expected_gross_actual).abs();
    let gross_ok = gross_diff_actual <= TOL;

    let ga_sum_actual = p.misc_expense.actual
        + p.committee_honorarium.actual
        + p.bonuses_incentives.actual
        + p.office_supplies.actual;
    let ga_diff_actual = (p.total_gen_admin_expenses.actual - ga_sum_actual).abs();
    let ga_ok = ga_diff_actual <= TOL;

    let expected_net_actual =
        p.total_revenues.actual - p.total_operating_expenses.actual - p.total_gen_admin_expenses.actual;
    let net_diff_actual = (p.net_margin.actual - expected_net_actual).abs();
    let net_ok = net_diff_actual <= TOL;

    let expected_net_todate =
        p.total_revenues.to_date - p.total_operating_expenses.to_date - p.total_gen_admin_expenses.to_date;
    let net_diff_todate = (p.net_margin.to_date - expected_net_todate).abs();
    let net_todate_ok = net_diff_todate <= TOL;

    let mut checks = vec![
        AccountingCheckItem {
            key: "balance_sheet_eq".to_string(),
            label: "Assets = Liabilities + Equity".to_string(),
            passed: assets_eq_liab_ok,
            expected: eq_liab_sum,
            actual: pos.total_assets,
            difference: pos.total_assets - eq_liab_sum,
            message: if assets_eq_liab_ok {
                "Statement of Financial Position balances cleanly.".to_string()
            } else {
                format!(
                    "Total Assets differs from Liabilities + Capital by PHP {:.2}",
                    pos.total_assets - eq_liab_sum
                )
            },
        },
        AccountingCheckItem {
            key: "assets_sum".to_string(),
            label: "Asset Line Sum = Total Assets".to_string(),
            passed: assets_sum_ok,
            expected: assets_component_sum,
            actual: pos.total_assets,
            difference: pos.total_assets - assets_component_sum,
            message: if assets_sum_ok {
                "Asset line items sum to Total Assets.".to_string()
            } else {
                format!(
                    "Asset line sum variance of PHP {:.2}",
                    pos.total_assets - assets_component_sum
                )
            },
        },
        AccountingCheckItem {
            key: "net_margin_actual".to_string(),
            label: "Revenues - Expenses = Net Margin (Actual)".to_string(),
            passed: net_ok && rev_ok && opex_ok && gross_ok && ga_ok,
            expected: expected_net_actual,
            actual: p.net_margin.actual,
            difference: p.net_margin.actual - expected_net_actual,
            message: if net_ok && rev_ok && opex_ok && gross_ok && ga_ok {
                "Monthly Performance revenues, expenses, and net margin reconcile.".to_string()
            } else {
                format!(
                    "Monthly Net Margin variance of PHP {:.2}",
                    p.net_margin.actual - expected_net_actual
                )
            },
        },
        AccountingCheckItem {
            key: "net_margin_todate".to_string(),
            label: "Revenues - Expenses = Net Margin (To Date)".to_string(),
            passed: net_todate_ok,
            expected: expected_net_todate,
            actual: p.net_margin.to_date,
            difference: p.net_margin.to_date - expected_net_todate,
            message: if net_todate_ok {
                "Cumulative To-Date revenues, expenses, and net margin reconcile.".to_string()
            } else {
                format!(
                    "To-Date Net Margin variance of PHP {:.2}",
                    p.net_margin.to_date - expected_net_todate
                )
            },
        },
    ];

    let cf_ending_cash = report
        .cash_flow_items
        .iter()
        .find(|line| {
            let u = line.label.trim().to_uppercase();
            u.contains("CASH BALANCE, END") || u.contains("CASH BALANCE END")
        })
        .map(|line| {
            if line.to_date.abs() > 0.001 {
                line.to_date
            } else {
                line.actual
            }
        });
    let gl_cash_100_200 = report
        .subsidiary_ledgers
        .iter()
        .find(|acct| acct.code.trim() == "100-200")
        .map(|acct| acct.current_balance);

    if let (Some(cf_end), Some(gl_cash)) = (cf_ending_cash, gl_cash_100_200) {
        let gl_diff = cf_end - gl_cash;
        let bs_diff = cf_end - pos.cash_and_equivalents;
        let cash_ok = gl_diff.abs() <= TOL && bs_diff.abs() <= TOL;
        checks.push(AccountingCheckItem {
            key: "ending_cash_gl".to_string(),
            label: "Ending Cash == GL 100-200".to_string(),
            passed: cash_ok,
            expected: gl_cash,
            actual: cf_end,
            difference: gl_diff,
            message: if cash_ok {
                "CF Ending Cash, BS Cash & Equivalents, and GL 100-200 reconcile within PHP 0.01."
                    .to_string()
            } else {
                format!(
                    "Ending Cash differs from GL 100-200 by PHP {:.2} (BS Cash diff PHP {:.2})",
                    gl_diff, bs_diff
                )
            },
        });
    } else if let Some(gl_cash) = gl_cash_100_200 {
        let diff = pos.cash_and_equivalents - gl_cash;
        let cash_ok = diff.abs() <= TOL;
        checks.push(AccountingCheckItem {
            key: "ending_cash_gl".to_string(),
            label: "Ending Cash == GL 100-200".to_string(),
            passed: cash_ok,
            expected: gl_cash,
            actual: pos.cash_and_equivalents,
            difference: diff,
            message: if cash_ok {
                "BS Cash & Equivalents matches GL 100-200 within PHP 0.01.".to_string()
            } else {
                format!(
                    "BS Cash differs from GL 100-200 by PHP {:.2}",
                    diff
                )
            },
        });
    }

    let all_passed = checks.iter().all(|c| c.passed);
    AccountingValidation {
        all_passed,
        assets_balanced: assets_eq_liab_ok && assets_sum_ok,
        performance_balanced: net_ok && net_todate_ok && rev_ok && opex_ok && gross_ok && ga_ok,
        checks,
    }
}

pub(crate) fn infer_period_and_label_from_hint(hint: &str) -> (String, String) {
    let lower = hint.to_lowercase();
    let months = [
        ("january", "01", "January"),
        ("jan", "01", "January"),
        ("february", "02", "February"),
        ("feb", "02", "February"),
        ("march", "03", "March"),
        ("mar", "03", "March"),
        ("april", "04", "April"),
        ("apr", "04", "April"),
        ("may", "05", "May"),
        ("june", "06", "June"),
        ("jun", "06", "June"),
        ("july", "07", "July"),
        ("jul", "07", "July"),
        ("august", "08", "August"),
        ("aug", "08", "August"),
        ("september", "09", "September"),
        ("sept", "09", "September"),
        ("sep", "09", "September"),
        ("october", "10", "October"),
        ("oct", "10", "October"),
        ("november", "11", "November"),
        ("nov", "11", "November"),
        ("december", "12", "December"),
        ("dec", "12", "December"),
    ];

    let words: Vec<&str> = lower
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|w| !w.is_empty())
        .collect();

    let mut detected_year = "2026".to_string();
    for yr in ["2024", "2025", "2026", "2027"] {
        if words.contains(&yr) {
            detected_year = yr.to_string();
            break;
        }
    }

    for (token, mm, full) in months {
        if words.contains(&token) {
            return (
                format!("{}-{}", detected_year, mm),
                format!("{} {}", full, detected_year),
            );
        }
    }

    let now = chrono::Local::now();
    (
        now.format("%Y-%m").to_string(),
        now.format("%B %Y").to_string(),
    )
}

async fn list_monthly_reports(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["fin-reports", "inst-minutes"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let mut reports = app.monthly_reports.clone();
    reports.sort_by(|a, b| a.period.cmp(&b.period).then(a.version.cmp(&b.version)));
    Json(reports).into_response()
}

async fn save_monthly_report(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<SaveMonthlyReportRequest>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["fin-reports"]) {
        return err.into_response();
    }
    let mut report = payload.report;
    let period = report.period.trim().to_string();
    if period.is_empty() || report.label.trim().is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Report period and label are required" })),
        )
            .into_response();
    }

    report.period = period.clone();
    report.uploaded_at = chrono::Utc::now().to_rfc3339();

    for line in &mut report.cash_flow_items {
        if line.section.as_deref() == Some("SUMMARY") {
            continue;
        }
        line.excess = line.cob_budget - line.to_date;
        line.utilization_rate = if line.cob_budget.abs() > 0.01 {
            ((line.to_date / line.cob_budget) * 1000.0).round() / 10.0
        } else {
            0.0
        };
    }
    for acct in &mut report.subsidiary_ledgers {
        if acct.delta.abs() < 0.001 && (acct.current_balance - acct.previous_balance).abs() >= 0.001 {
            acct.delta = acct.current_balance - acct.previous_balance;
        }
    }

    let save_mode = payload.save_mode.as_deref().unwrap_or("overwrite");
    let (saved_report, pending_reports) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        if save_mode == "version" {
            let max_version = app
                .monthly_reports
                .iter()
                .filter(|r| r.period == period)
                .map(|r| r.version)
                .max()
                .unwrap_or(0);
            let next_version = max_version + 1;
            report.version = next_version;
            report.id = if next_version == 1 {
                format!("MR-{}", period)
            } else {
                format!("MR-{}-v{}", period, next_version)
            };
            if next_version > 1 && !report.label.contains("(v") {
                report.label = format!("{} (v{})", report.label, next_version);
            }
            app.monthly_reports.push(report.clone());
        } else {
            // Default: overwrite existing report(s) for that period (or matching id)
            app.monthly_reports
                .retain(|r| r.period != period && r.id != report.id);
            let period_ref = format!("MOM-SBU-{}", period);
            app.institutional_docs.retain(|d| {
                !(d.source_report_id.is_some() && d.reference_no == period_ref)
            });
            report.version = 1;
            report.id = format!("MR-{}", period);
            app.monthly_reports.push(report.clone());
        }

        app.monthly_reports
            .sort_by(|a, b| a.period.cmp(&b.period).then(a.version.cmp(&b.version)));

        sync_report_minutes_to_institutional_docs(&mut app.institutional_docs, &report);
        let pending = prepare_monthly_reports_persist(&app);
        (report, pending)
    };

    if let Err(err_resp) = persist_pending(pending_reports).await {
        return err_resp.into_response();
    }

    let validation = validate_monthly_report(&saved_report);
    (
        StatusCode::OK,
        Json(serde_json::json!({
            "report": saved_report,
            "validation": validation
        })),
    )
        .into_response()
}

async fn extract_monthly_report(
    auth: AuthenticatedUser,
    headers: HeaderMap,
    req: Request,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["fin-reports"]) {
        return err.into_response();
    }
    let content_type = headers
        .get(axum::http::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_lowercase();

    if !content_type.starts_with("multipart/form-data") {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "Upload an Excel workbook (.xlsx) via multipart/form-data."
            })),
        )
            .into_response();
    }

    let mut multipart = match Multipart::from_request(req, &()).await {
        Ok(m) => m,
        Err(err) => {
            eprintln!("[monthly_reports::extract] Invalid multipart upload: {}", err);
            let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                StatusCode::PAYLOAD_TOO_LARGE
            } else {
                StatusCode::BAD_REQUEST
            };
            let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                "Uploaded .xlsx file exceeds the 15 MB maximum upload size."
            } else {
                "Invalid multipart .xlsx upload request."
            };
            return (status, Json(serde_json::json!({ "error": msg }))).into_response();
        }
    };

    let mut filename = String::from("monthly-report.xlsx");
    let mut file_bytes: Option<Vec<u8>> = None;

    loop {
        let field = match multipart.next_field().await {
            Ok(Some(f)) => f,
            Ok(None) => break,
            Err(err) => {
                eprintln!("[monthly_reports::extract] Multipart stream failed: {}", err);
                let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                    StatusCode::PAYLOAD_TOO_LARGE
                } else {
                    StatusCode::BAD_REQUEST
                };
                let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                    "Uploaded .xlsx file exceeds the 15 MB maximum upload size."
                } else {
                    "Failed to read multipart .xlsx upload."
                };
                return (status, Json(serde_json::json!({ "error": msg }))).into_response();
            }
        };
        let field_name = field.name().unwrap_or("").to_string();
        if field_name == "file" || field_name == "xlsx" {
            if let Some(fname) = field.file_name() {
                filename = excel_parser::sanitize_upload_filename(fname, "monthly-report.xlsx");
            }
            match field.bytes().await {
                Ok(b) if !b.is_empty() => {
                    file_bytes = Some(b.to_vec());
                }
                Ok(_) => {}
                Err(err) => {
                    eprintln!("[monthly_reports::extract] Multipart byte read failed: {}", err);
                    let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                        StatusCode::PAYLOAD_TOO_LARGE
                    } else {
                        StatusCode::BAD_REQUEST
                    };
                    let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                        "Uploaded .xlsx file exceeds the 15 MB maximum upload size."
                    } else {
                        "Failed to read uploaded .xlsx file bytes."
                    };
                    return (status, Json(serde_json::json!({ "error": msg }))).into_response();
                }
            }
        } else if field_name == "filename" {
            if let Ok(txt) = field.text().await {
                if !txt.trim().is_empty() {
                    filename = excel_parser::sanitize_upload_filename(&txt, "monthly-report.xlsx");
                }
            }
        }
    }

    let Some(bytes) = file_bytes else {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "No .xlsx file was included in the upload." })),
        )
            .into_response();
    };

    if !filename.to_lowercase().ends_with(".xlsx") {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Only Excel (.xlsx) workbooks are supported." })),
        )
            .into_response();
    }

    let outcome = match tokio::task::spawn_blocking(move || {
        excel_parser::parse_sbu_excel_workbook(&bytes, &filename)
    })
    .await
    {
        Ok(Ok(o)) => o,
        Ok(Err(err)) => {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": err })),
            )
                .into_response();
        }
        Err(err) => {
            eprintln!("[monthly_reports::extract] spawn_blocking failed: {}", err);
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": "Failed to extract monthly report workbook." })),
            )
                .into_response();
        }
    };

    let validation = validate_monthly_report(&outcome.report);
    (
        StatusCode::OK,
        Json(ExtractMonthlyReportResponse {
            report: outcome.report,
            validation,
            extraction_mode: "excel_calamine".to_string(),
            sheets_parsed: outcome.sheets_parsed,
            sheet_badges: outcome.sheet_badges,
            warnings: outcome.warnings,
        }),
    )
        .into_response()
}

fn verify_admin_delete_password(
    app: &AppState,
    actor: &PersonnelAccount,
    headers: &HeaderMap,
    body: &Bytes,
) -> Result<(), (StatusCode, Json<serde_json::Value>)> {
    if !actor.is_admin {
        return Err((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "Only administrators can permanently delete records."
            })),
        ));
    }

    let rate_key = format!(
        "admin_delete:{}:{}",
        AuthRateLimiter::extract_client_ip(headers),
        actor.username.to_lowercase()
    );
    app.rate_limiter.check_allowed(&rate_key)?;

    let header_pw = headers
        .get("x-admin-password")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let body_pw = if !body.is_empty() {
        serde_json::from_slice::<DeleteMonthlyReportRequest>(body)
            .ok()
            .map(|p| p.password.trim().to_string())
            .filter(|s| !s.is_empty())
    } else {
        None
    };

    let supplied_pw = header_pw.or(body_pw).unwrap_or_default();
    if supplied_pw.is_empty() {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({
                "error": "Admin authorization password is required",
                "message": "Admin authorization password is required"
            })),
        ));
    }

    let authorized = app
        .personnel_accounts
        .iter()
        .find(|p| p.id == actor.id && p.is_admin && p.is_active)
        .map(|p| auth::verify_password_hash(&supplied_pw, &p.password))
        .unwrap_or(false);

    if !authorized {
        app.rate_limiter.record_failure(&rate_key);
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({
                "error": "Invalid admin authorization password",
                "message": "Invalid admin authorization password"
            })),
        ));
    }

    app.rate_limiter.clear(&rate_key);
    Ok(())
}

async fn delete_monthly_report(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    let ((resolved_id, resolved_period), pending_reports) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        if let Err(err) = verify_admin_delete_password(&app, &auth.0, &headers, &body) {
            return err.into_response();
        }

        let target_period = app
            .monthly_reports
            .iter()
            .find(|r| r.id == id || r.period == id)
            .map(|r| (r.id.clone(), r.period.clone()));

        let Some((resolved_id, resolved_period)) = target_period else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Monthly report not found" })),
            )
                .into_response();
        };

        app.monthly_reports.retain(|r| r.id != resolved_id);
        app.institutional_docs
            .retain(|d| d.source_report_id.as_deref() != Some(resolved_id.as_str()));
        let pending = prepare_monthly_reports_persist(&app);
        ((resolved_id, resolved_period), pending)
    };

    if let Err(err_resp) = persist_pending(pending_reports).await {
        return err_resp.into_response();
    }

    (
        StatusCode::OK,
        Json(serde_json::json!({
            "status": "deleted",
            "id": resolved_id,
            "period": resolved_period
        })),
    )
        .into_response()
}

// Institutional Endpoints
fn resolve_institutional_pdf_category(raw: &str) -> Option<(&'static str, &'static str)> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "highlights" => Some(("highlights", "inst-highlights")),
        "minutes" => Some(("minutes", "inst-minutes")),
        "policies" => Some(("policies", "inst-policies")),
        "resolutions" => Some(("resolutions", "inst-resolutions")),
        "nea" => Some(("nea", "inst-nea")),
        _ => None,
    }
}

fn invalid_institutional_category_response() -> Response {
    (
        StatusCode::BAD_REQUEST,
        Json(serde_json::json!({
            "error": "INVALID_CATEGORY",
            "message": "Invalid institutional document category. Expected one of: highlights, minutes, policies, resolutions, nea."
        })),
    )
        .into_response()
}

fn is_valid_pdf_bytes(bytes: &[u8]) -> bool {
    if bytes.len() < 5 {
        return false;
    }
    let header_len = bytes.len().min(1024);
    bytes[..header_len].windows(5).any(|w| w == b"%PDF-")
}

fn sanitize_pdf_download_filename(raw: &str, fallback_id: &str) -> String {
    let base = excel_parser::sanitize_upload_filename(raw, fallback_id);
    let safe: String = base
        .chars()
        .map(|c| match c {
            '"' | '\\' | ';' | '\r' | '\n' => '_',
            _ => c,
        })
        .collect();
    let trimmed = safe.trim();
    let with_ext = if trimmed.to_ascii_lowercase().ends_with(".pdf") {
        trimmed.to_string()
    } else {
        format!("{}.pdf", trimmed)
    };
    if with_ext == ".pdf" {
        format!("{}.pdf", fallback_id)
    } else {
        with_ext
    }
}

fn resolve_institutional_pdf_dir(app: &AppState) -> PathBuf {
    app.institutional_pdf_storage_dir
        .clone()
        .unwrap_or_else(storage::resolve_pdf_archives_dir)
}

fn resolve_institutional_pdf_file_path(
    base_dir: &std::path::Path,
    category: &str,
    stored_filename: &str,
) -> Option<PathBuf> {
    let file_name = std::path::Path::new(stored_filename).file_name()?.to_str()?;
    if file_name != stored_filename
        || file_name.is_empty()
        || file_name == "."
        || file_name == ".."
        || !file_name.to_ascii_lowercase().ends_with(".pdf")
    {
        return None;
    }
    Some(base_dir.join(category).join(file_name))
}

#[derive(Deserialize)]
struct PdfDownloadQuery {
    #[serde(default)]
    download: Option<String>,
}

async fn list_institutional_pdf_documents(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(category): Path<String>,
) -> impl IntoResponse {
    let Some((canonical_category, subtab_id)) = resolve_institutional_pdf_category(&category) else {
        return invalid_institutional_category_response();
    };
    if let Err(err) = auth.require_any_subtab(&[subtab_id]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let mut docs: Vec<InstitutionalPdfDocument> = app
        .institutional_pdfs
        .iter()
        .filter(|d| d.category == canonical_category)
        .cloned()
        .collect();
    docs.sort_by(|a, b| {
        b.date_issued
            .cmp(&a.date_issued)
            .then_with(|| b.uploaded_at.cmp(&a.uploaded_at))
    });
    Json(docs).into_response()
}

async fn upload_institutional_pdf_document(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(category): Path<String>,
    headers: HeaderMap,
    req: Request,
) -> impl IntoResponse {
    let Some((canonical_category, subtab_id)) = resolve_institutional_pdf_category(&category) else {
        return invalid_institutional_category_response();
    };
    if let Err(err) = auth.require_any_subtab(&[subtab_id]) {
        return err.into_response();
    }

    let content_type = headers
        .get(axum::http::header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_lowercase();
    if !content_type.starts_with("multipart/form-data") {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_CONTENT_TYPE",
                "message": "Upload a PDF document via multipart/form-data."
            })),
        )
            .into_response();
    }

    let mut multipart = match Multipart::from_request(req, &()).await {
        Ok(m) => m,
        Err(err) => {
            let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                StatusCode::PAYLOAD_TOO_LARGE
            } else {
                StatusCode::BAD_REQUEST
            };
            let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                "Uploaded PDF exceeds the 25 MB maximum upload size."
            } else {
                "Invalid multipart PDF upload request."
            };
            return (status, Json(serde_json::json!({ "error": msg, "message": msg }))).into_response();
        }
    };

    let mut title: Option<String> = None;
    let mut reference_no: Option<String> = None;
    let mut date_issued: Option<String> = None;
    let mut original_filename: Option<String> = None;
    let mut file_bytes: Option<Vec<u8>> = None;

    loop {
        let field = match multipart.next_field().await {
            Ok(Some(f)) => f,
            Ok(None) => break,
            Err(err) => {
                let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                    StatusCode::PAYLOAD_TOO_LARGE
                } else {
                    StatusCode::BAD_REQUEST
                };
                let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                    "Uploaded PDF exceeds the 25 MB maximum upload size."
                } else {
                    "Failed to read multipart PDF upload."
                };
                return (status, Json(serde_json::json!({ "error": msg, "message": msg }))).into_response();
            }
        };

        let field_name = field.name().unwrap_or("").trim().to_ascii_lowercase();
        match field_name.as_str() {
            "title" => {
                if let Ok(val) = field.text().await {
                    title = Some(val);
                }
            }
            "reference_no" | "reference_number" | "reference" => {
                if let Ok(val) = field.text().await {
                    reference_no = Some(val);
                }
            }
            "date" | "date_issued" => {
                if let Ok(val) = field.text().await {
                    date_issued = Some(val);
                }
            }
            "file" | "pdf" => {
                if let Some(fname) = field.file_name() {
                    original_filename = Some(fname.to_string());
                }
                match field.bytes().await {
                    Ok(bytes) => {
                        file_bytes = Some(bytes.to_vec());
                    }
                    Err(err) => {
                        let status = if err.status() == StatusCode::PAYLOAD_TOO_LARGE {
                            StatusCode::PAYLOAD_TOO_LARGE
                        } else {
                            StatusCode::BAD_REQUEST
                        };
                        let msg = if status == StatusCode::PAYLOAD_TOO_LARGE {
                            "Uploaded PDF exceeds the 25 MB maximum upload size."
                        } else {
                            "Failed to read uploaded PDF byte stream."
                        };
                        return (status, Json(serde_json::json!({ "error": msg, "message": msg })))
                            .into_response();
                    }
                }
            }
            _ => {}
        }
    }

    let clean_title = title.unwrap_or_default().trim().to_string();
    if clean_title.is_empty() || clean_title.chars().count() > 240 {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Document Title is required and must be 240 characters or fewer."
            })),
        )
            .into_response();
    }

    let clean_ref = reference_no.unwrap_or_default().trim().to_string();
    if clean_ref.chars().count() > 100 {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Reference number must be 100 characters or fewer."
            })),
        )
            .into_response();
    }

    let clean_date = date_issued.unwrap_or_default().trim().to_string();
    if chrono::NaiveDate::parse_from_str(&clean_date, "%Y-%m-%d").is_err() {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Date Issued must be a valid YYYY-MM-DD date."
            })),
        )
            .into_response();
    }

    let Some(bytes) = file_bytes else {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "A .pdf file stream is required."
            })),
        )
            .into_response();
    };

    if bytes.is_empty() {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Uploaded PDF file is empty."
            })),
        )
            .into_response();
    }

    if bytes.len() > PDF_UPLOAD_BODY_LIMIT_BYTES {
        return (
            StatusCode::PAYLOAD_TOO_LARGE,
            Json(serde_json::json!({
                "error": "PAYLOAD_TOO_LARGE",
                "message": "Uploaded PDF exceeds the 25 MB maximum upload size."
            })),
        )
            .into_response();
    }

    if let Some(ref raw_name) = original_filename {
        let lower = raw_name.trim().to_ascii_lowercase();
        if !lower.is_empty() && !lower.ends_with(".pdf") {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "INVALID_FILE_TYPE",
                    "message": "Only .pdf files are supported for institutional archiving."
                })),
            )
                .into_response();
        }
    }

    if !is_valid_pdf_bytes(&bytes) {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_PDF_CONTENT",
                "message": "Uploaded file is not a valid PDF document (missing %PDF- header)."
            })),
        )
            .into_response();
    }

    let mut rand_bytes = [0u8; 4];
    rand::RngCore::fill_bytes(&mut rand::thread_rng(), &mut rand_bytes);
    let now = chrono::Utc::now();
    let doc_id = format!("PDF-{}-{}", now.format("%Y%m%d"), hex::encode(rand_bytes));
    let stored_filename = format!("{}.pdf", doc_id);
    let display_filename = sanitize_pdf_download_filename(
        original_filename.as_deref().unwrap_or(&stored_filename),
        &doc_id,
    );

    let storage_base = {
        let app = state.read().unwrap_or_else(|e| e.into_inner());
        resolve_institutional_pdf_dir(&app)
    };
    let Some(target_file_path) =
        resolve_institutional_pdf_file_path(&storage_base, canonical_category, &stored_filename)
    else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({
                "error": "STORAGE_ERROR",
                "message": "Unable to resolve PDF archive target path."
            })),
        )
            .into_response();
    };

    let file_size_bytes = bytes.len() as u64;
    if let Err(err) = storage::atomic_write_bytes(&target_file_path, bytes).await {
        return storage::persist_error_response(&err).into_response();
    }

    let new_doc = InstitutionalPdfDocument {
        id: doc_id.clone(),
        category: canonical_category.to_string(),
        title: clean_title,
        reference_no: clean_ref,
        date_issued: clean_date,
        original_filename: display_filename,
        stored_filename,
        file_size_bytes,
        content_type: "application/pdf".to_string(),
        uploaded_by_name: auth.0.name.clone(),
        uploaded_by_username: auth.0.username.clone(),
        uploaded_at: now.to_rfc3339(),
    };

    let pending = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        app.institutional_pdfs.push(new_doc.clone());
        prepare_institutional_pdfs_persist(&app)
    };

    if let Err(err_resp) = persist_pending(pending).await {
        {
            let mut app = state.write().unwrap_or_else(|e| e.into_inner());
            app.institutional_pdfs.retain(|d| d.id != doc_id);
        }
        let _ = tokio::fs::remove_file(&target_file_path).await;
        return err_resp.into_response();
    }

    (StatusCode::CREATED, Json(new_doc)).into_response()
}

async fn serve_institutional_pdf_file(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path((category, id)): Path<(String, String)>,
    Query(query): Query<PdfDownloadQuery>,
) -> impl IntoResponse {
    let Some((canonical_category, subtab_id)) = resolve_institutional_pdf_category(&category) else {
        return invalid_institutional_category_response();
    };
    if let Err(err) = auth.require_any_subtab(&[subtab_id]) {
        return err.into_response();
    }

    let (doc, storage_base) = {
        let app = state.read().unwrap_or_else(|e| e.into_inner());
        let Some(found) = app
            .institutional_pdfs
            .iter()
            .find(|d| d.id == id && d.category == canonical_category)
            .cloned()
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Archived PDF document not found."
                })),
            )
                .into_response();
        };
        (found, resolve_institutional_pdf_dir(&app))
    };

    let Some(file_path) =
        resolve_institutional_pdf_file_path(&storage_base, canonical_category, &doc.stored_filename)
    else {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({
                "error": "STORAGE_ERROR",
                "message": "Invalid stored PDF path."
            })),
        )
            .into_response();
    };

    let bytes = match tokio::fs::read(&file_path).await {
        Ok(b) => b,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "FILE_MISSING",
                    "message": "The archived PDF binary file is missing from storage."
                })),
            )
                .into_response();
        }
        Err(err) => {
            eprintln!(
                "[institutional_pdf] Failed reading '{}': {}",
                file_path.display(),
                err
            );
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({
                    "error": "STORAGE_ERROR",
                    "message": "Failed to read archived PDF file."
                })),
            )
                .into_response();
        }
    };

    let disposition_kind = match query.download.as_deref() {
        Some("1") | Some("true") => "attachment",
        _ => "inline",
    };
    let safe_name = sanitize_pdf_download_filename(&doc.original_filename, &doc.id);
    let disposition_value = format!("{}; filename=\"{}\"", disposition_kind, safe_name);

    let mut resp = (StatusCode::OK, bytes).into_response();
    let resp_headers = resp.headers_mut();
    resp_headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/pdf"));
    if let Ok(val) = HeaderValue::from_str(&disposition_value) {
        resp_headers.insert(CONTENT_DISPOSITION, val);
    }
    resp
}

async fn delete_institutional_pdf_document(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path((category, id)): Path<(String, String)>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    let Some((canonical_category, _subtab_id)) = resolve_institutional_pdf_category(&category) else {
        return invalid_institutional_category_response();
    };

    let (removed_idx, removed_doc, target_file_path, pending) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        if let Err(err) = verify_admin_delete_password(&app, &auth.0, &headers, &body) {
            return err.into_response();
        }

        let Some(idx) = app
            .institutional_pdfs
            .iter()
            .position(|d| d.id == id && d.category == canonical_category)
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Archived PDF document not found."
                })),
            )
                .into_response();
        };

        let removed = app.institutional_pdfs.remove(idx);
        let storage_base = resolve_institutional_pdf_dir(&app);
        let file_path = resolve_institutional_pdf_file_path(
            &storage_base,
            canonical_category,
            &removed.stored_filename,
        );
        let pending =
            prepare_institutional_pdfs_persist(&app);
        (idx, removed, file_path, pending)
    };

    if let Err(err_resp) = persist_pending(pending).await {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let insert_idx = removed_idx.min(app.institutional_pdfs.len());
        app.institutional_pdfs.insert(insert_idx, removed_doc);
        return err_resp.into_response();
    }

    if let Some(path) = target_file_path {
        if let Err(err) = tokio::fs::remove_file(&path).await {
            if err.kind() != std::io::ErrorKind::NotFound {
                eprintln!(
                    "[institutional_pdf] Failed deleting archived PDF '{}': {}",
                    path.display(),
                    err
                );
            }
        }
    }

    Json(serde_json::json!({
        "deleted": true,
        "id": id,
        "category": canonical_category
    }))
    .into_response()
}

// General Endpoints
async fn list_projects(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["gen-projects", "overview"]) {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Json(app.projects.clone()).into_response()
}

#[derive(Deserialize)]
struct CreateProjectPayload {
    name: String,
    location: String,
    capacity_kwp: f64,
    date_implemented: String,
    batch: String,
    status: String,
}

async fn create_project(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreateProjectPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["gen-projects"]) {
        return err.into_response();
    }
    let (new_project, pending_projects) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let id = format!("PRJ-{:03}", app.projects.len() + 1);

        let new_project = Project {
            id,
            name: payload.name,
            location: payload.location,
            capacity_kwp: payload.capacity_kwp,
            date_implemented: payload.date_implemented,
            batch: payload.batch,
            status: payload.status,
            active_mco_count: 0,
            active_agents: 1,
            collection_efficiency: 100.0,
        };

        app.projects.push(new_project.clone());
        let pending = prepare_projects_persist(&app);
        (new_project, pending)
    };

    if let Err(err_resp) = persist_pending(pending_projects).await {
        return err_resp.into_response();
    }
    (StatusCode::CREATED, Json(new_project)).into_response()
}

// ==========================================
// General / Deliverables Calendar & Tracker
// ==========================================

const VALID_DELIVERABLE_CATEGORIES: [&str; 5] = [
    "Report Deadline",
    "Field Activity",
    "Meeting",
    "Institutional Event",
    "Submission",
];

const VALID_DELIVERABLE_STATUSES: [&str; 3] = ["Pending", "In Progress", "Completed"];

const VALID_RECURRENCE_FREQUENCIES: [&str; 7] = [
    "none",
    "daily",
    "weekly",
    "monthly_day",
    "monthly_last_weekday",
    "yearly",
    "custom",
];

const VALID_RECURRENCE_END_TYPES: [&str; 3] = ["never", "on_date", "after_count"];

fn default_color_for_category(category: &str) -> &'static str {
    match category {
        "Report Deadline" => "#e11d48",
        "Field Activity" => "#006784",
        "Meeting" => "#4f46e5",
        "Institutional Event" => "#d97706",
        "Submission" => "#059669",
        _ => "#006784",
    }
}

fn parse_deliverable_id(id: &str) -> Option<(u32, u32)> {
    let parts: Vec<&str> = id.trim().split('-').collect();
    if parts.len() == 4 && parts[0].eq_ignore_ascii_case("SBU") && parts[1].eq_ignore_ascii_case("DEL") {
        let year = parts[2].parse::<u32>().ok()?;
        let seq = parts[3].parse::<u32>().ok()?;
        return Some((year, seq));
    }
    None
}

fn next_deliverable_id(app: &mut AppState, year: u32) -> String {
    let existing_max = app
        .deliverables
        .iter()
        .filter_map(|d| parse_deliverable_id(&d.id))
        .filter(|(y, _)| *y == year)
        .map(|(_, seq)| seq)
        .max()
        .unwrap_or(0);

    let counter = app.deliverable_sequence_counters.entry(year).or_insert(0);
    let next_seq = (*counter).max(existing_max) + 1;
    *counter = next_seq;
    format!("SBU-DEL-{}-{:04}", year, next_seq)
}

fn prepare_deliverables_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.deliverables_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::Deliverables {
        pool: app.db_pool.clone(),
        path: app.deliverables_store_path.clone(),
        snap: DeliverablesStoreSnapshot {
            deliverables: app.deliverables.clone(),
            sequence_counters: app.deliverable_sequence_counters.clone(),
        },
    })
}

fn load_deliverables_store(app: &mut AppState, path: &PathBuf) {
    app.deliverables_store_path = Some(path.clone());
    if path.exists() {
        if let Ok(raw) = std::fs::read_to_string(path) {
            if let Ok(snapshot) = serde_json::from_str::<DeliverablesStoreSnapshot>(&raw) {
                app.deliverables = snapshot.deliverables;
                app.deliverable_sequence_counters = snapshot.sequence_counters;
            } else if let Ok(items) = serde_json::from_str::<Vec<DeliverableEvent>>(&raw) {
                app.deliverables = items;
            }
        }
    }
    for del in &app.deliverables {
        if let Some((yr, seq)) = parse_deliverable_id(&del.id) {
            let entry = app.deliverable_sequence_counters.entry(yr).or_insert(0);
            if seq > *entry {
                *entry = seq;
            }
        }
    }
}

fn normalize_recurrence_rule(
    rule: &RecurrenceRule,
    start_date: chrono::NaiveDate,
) -> Result<RecurrenceRule, (StatusCode, Json<serde_json::Value>)> {
    let freq_raw = rule.frequency.trim().to_lowercase();
    let frequency = if freq_raw.is_empty() {
        "none".to_string()
    } else if VALID_RECURRENCE_FREQUENCIES.contains(&freq_raw.as_str()) {
        freq_raw
    } else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_RECURRENCE",
                "message": "Unsupported recurrence frequency."
            })),
        ));
    };

    let interval = rule.interval.max(1);
    let mut days_of_week: Vec<u8> = rule
        .days_of_week
        .iter()
        .copied()
        .filter(|d| *d <= 6)
        .collect();
    days_of_week.sort_unstable();
    days_of_week.dedup();

    let end_raw = rule.end_type.trim().to_lowercase();
    let end_type = if end_raw.is_empty() {
        "never".to_string()
    } else if VALID_RECURRENCE_END_TYPES.contains(&end_raw.as_str()) {
        end_raw
    } else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_RECURRENCE",
                "message": "Recurrence end_type must be never, on_date, or after_count."
            })),
        ));
    };

    let end_date = if end_type == "on_date" {
        let Some(ref raw_end) = rule.end_date else {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "Recurrence end_date is required when end_type is on_date."
                })),
            ));
        };
        let parsed = chrono::NaiveDate::parse_from_str(raw_end.trim(), "%Y-%m-%d").map_err(|_| {
            (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "INVALID_DATE",
                    "message": "Recurrence end_date must be formatted as YYYY-MM-DD."
                })),
            )
        })?;
        if parsed < start_date {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "INVALID_DATE",
                    "message": "Recurrence end_date cannot be earlier than start_date."
                })),
            ));
        }
        Some(parsed.format("%Y-%m-%d").to_string())
    } else {
        None
    };

    let count = if end_type == "after_count" {
        let c = rule.count.unwrap_or(0);
        if c == 0 {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "Recurrence count must be at least 1 when end_type is after_count."
                })),
            ));
        }
        Some(c)
    } else {
        None
    };

    Ok(RecurrenceRule {
        frequency,
        interval,
        days_of_week,
        end_type,
        end_date,
        count,
    })
}

fn validate_hhmm(raw: &str, field_name: &str) -> Result<String, (StatusCode, Json<serde_json::Value>)> {
    let trimmed = raw.trim();
    if chrono::NaiveTime::parse_from_str(trimmed, "%H:%M").is_err() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_TIME",
                "message": format!("{} must be formatted as HH:MM.", field_name)
            })),
        ));
    }
    Ok(trimmed.to_string())
}

fn validate_deliverable_payload(
    payload: &DeliverablePayload,
) -> Result<(String, String, String, String, String, RecurrenceRule), (StatusCode, Json<serde_json::Value>)> {
    let title = payload.title.trim().to_string();
    if title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Deliverable title is required."
            })),
        ));
    }

    let Some(&category) = VALID_DELIVERABLE_CATEGORIES
        .iter()
        .find(|c| c.eq_ignore_ascii_case(payload.category.trim()))
    else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_CATEGORY",
                "message": "Category must be Report Deadline, Field Activity, Meeting, Institutional Event, or Submission."
            })),
        ));
    };

    let start_date = chrono::NaiveDate::parse_from_str(payload.start_date.trim(), "%Y-%m-%d").map_err(|_| {
        (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_DATE",
                "message": "start_date must be formatted as YYYY-MM-DD."
            })),
        )
    })?;

    let end_date_raw = if payload.end_date.trim().is_empty() {
        payload.start_date.trim()
    } else {
        payload.end_date.trim()
    };
    let end_date = chrono::NaiveDate::parse_from_str(end_date_raw, "%Y-%m-%d").map_err(|_| {
        (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_DATE",
                "message": "end_date must be formatted as YYYY-MM-DD."
            })),
        )
    })?;

    if end_date < start_date {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_DATE_RANGE",
                "message": "End date cannot be earlier than start date."
            })),
        ));
    }

    let (start_time, end_time) = if payload.is_all_day {
        (String::new(), String::new())
    } else {
        let st = validate_hhmm(
            if payload.start_time.trim().is_empty() { "08:00" } else { payload.start_time.trim() },
            "start_time",
        )?;
        let et = validate_hhmm(
            if payload.end_time.trim().is_empty() { "09:00" } else { payload.end_time.trim() },
            "end_time",
        )?;
        if start_date == end_date && et <= st {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "INVALID_TIME_RANGE",
                    "message": "End time must be after start time on the same date."
                })),
            ));
        }
        (st, et)
    };

    let status_input = if payload.status.trim().is_empty() {
        "Pending"
    } else {
        payload.status.trim()
    };
    let Some(&status) = VALID_DELIVERABLE_STATUSES
        .iter()
        .find(|s| s.eq_ignore_ascii_case(status_input))
    else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_STATUS",
                "message": "Status must be Pending, In Progress, or Completed."
            })),
        ));
    };

    let recurrence = normalize_recurrence_rule(&payload.recurrence, start_date)?;
    Ok((
        title,
        category.to_string(),
        status.to_string(),
        start_time,
        end_time,
        recurrence,
    ))
}

async fn list_deliverables(
    State(state): State<Arc<RwLock<AppState>>>,
    _auth: AuthenticatedUser,
) -> impl IntoResponse {
    let app = state.read().unwrap_or_else(|e| e.into_inner());

    let mut list = app.deliverables.clone();
    list.sort_by(|a, b| {
        a.start_date
            .cmp(&b.start_date)
            .then_with(|| a.start_time.cmp(&b.start_time))
            .then_with(|| a.id.cmp(&b.id))
    });
    Json(list).into_response()
}

async fn create_deliverable(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<DeliverablePayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["general-calendar-edit", "general-deliverables-edit"]) {
        return err.into_response();
    }
    let actor_name = auth.0.name.clone();
    let (record, pending_del) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let (title, category, status, start_time, end_time, recurrence) =
            match validate_deliverable_payload(&payload) {
                Ok(v) => v,
                Err(err) => return err.into_response(),
            };

        let now = chrono::Local::now();
        let stamp = now.format("%Y-%m-%d %H:%M:%S").to_string();
        let year = now.format("%Y").to_string().parse::<u32>().unwrap_or(2026);
        let id = next_deliverable_id(&mut app, year);

        let start_date = payload.start_date.trim().to_string();
        let end_date = if payload.end_date.trim().is_empty() {
            start_date.clone()
        } else {
            payload.end_date.trim().to_string()
        };
        let color = if payload.color.trim().is_empty() {
            default_color_for_category(&category).to_string()
        } else {
            payload.color.trim().to_string()
        };
        let reminder = if payload.reminder.trim().is_empty() {
            "none".to_string()
        } else {
            payload.reminder.trim().to_string()
        };

        let record = DeliverableEvent {
            id,
            title,
            category,
            color,
            start_date,
            end_date,
            is_all_day: payload.is_all_day,
            start_time,
            end_time,
            location: payload.location.trim().to_string(),
            assigned_to: payload.assigned_to.trim().to_string(),
            status,
            reminder,
            description: payload.description.trim().to_string(),
            recurrence,
            excluded_dates: Vec::new(),
            completed_dates: Vec::new(),
            created_by: actor_name,
            created_at: stamp.clone(),
            updated_at: stamp,
        };

        app.deliverables.push(record.clone());
        let pending = prepare_deliverables_persist(&app);
        (record, pending)
    };

    if let Err(err_resp) = persist_pending(pending_del).await {
        return err_resp.into_response();
    }
    (StatusCode::CREATED, Json(record)).into_response()
}

async fn update_deliverable(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<DeliverablePayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["general-calendar-edit", "general-deliverables-edit"]) {
        return err.into_response();
    }
    let actor_name = auth.0.name.clone();
    let (updated_event, pending_del) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let (title, category, status, start_time, end_time, recurrence) =
            match validate_deliverable_payload(&payload) {
                Ok(v) => v,
                Err(err) => return err.into_response(),
            };

        let Some(idx) = app.deliverables.iter().position(|d| d.id == id) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Deliverable event not found."
                })),
            )
                .into_response();
        };

        let now = chrono::Local::now();
        let stamp = now.format("%Y-%m-%d %H:%M:%S").to_string();
        let year = now.format("%Y").to_string().parse::<u32>().unwrap_or(2026);
        let start_date = payload.start_date.trim().to_string();
        let end_date = if payload.end_date.trim().is_empty() {
            start_date.clone()
        } else {
            payload.end_date.trim().to_string()
        };
        let color = if payload.color.trim().is_empty() {
            default_color_for_category(&category).to_string()
        } else {
            payload.color.trim().to_string()
        };
        let reminder = if payload.reminder.trim().is_empty() {
            "none".to_string()
        } else {
            payload.reminder.trim().to_string()
        };

        let is_single_scope = payload
            .edit_scope
            .as_deref()
            .map(|s| s.eq_ignore_ascii_case("single"))
            .unwrap_or(false);

        if is_single_scope && app.deliverables[idx].recurrence.frequency != "none" {
            let occ_date = payload
                .occurrence_date
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or(start_date.as_str())
                .to_string();

            if chrono::NaiveDate::parse_from_str(&occ_date, "%Y-%m-%d").is_err() {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "INVALID_DATE",
                        "message": "occurrence_date must be formatted as YYYY-MM-DD."
                    })),
                )
                    .into_response();
            }

            if !app.deliverables[idx].excluded_dates.iter().any(|d| d == &occ_date) {
                app.deliverables[idx].excluded_dates.push(occ_date.clone());
            }
            app.deliverables[idx].completed_dates.retain(|d| d != &occ_date);
            app.deliverables[idx].updated_at = stamp.clone();

            let new_id = next_deliverable_id(&mut app, year);
            let standalone = DeliverableEvent {
                id: new_id,
                title,
                category,
                color,
                start_date,
                end_date,
                is_all_day: payload.is_all_day,
                start_time,
                end_time,
                location: payload.location.trim().to_string(),
                assigned_to: payload.assigned_to.trim().to_string(),
                status,
                reminder,
                description: payload.description.trim().to_string(),
                recurrence: RecurrenceRule::default(),
                excluded_dates: Vec::new(),
                completed_dates: Vec::new(),
                created_by: actor_name,
                created_at: stamp.clone(),
                updated_at: stamp,
            };

            app.deliverables.push(standalone.clone());
            let pending = prepare_deliverables_persist(&app);
            (standalone, pending)
        } else {
            let item = &mut app.deliverables[idx];
            item.title = title;
            item.category = category;
            item.color = color;
            item.start_date = start_date;
            item.end_date = end_date;
            item.is_all_day = payload.is_all_day;
            item.start_time = start_time;
            item.end_time = end_time;
            item.location = payload.location.trim().to_string();
            item.assigned_to = payload.assigned_to.trim().to_string();
            item.status = status;
            item.reminder = reminder;
            item.description = payload.description.trim().to_string();
            item.recurrence = recurrence;
            item.updated_at = stamp;

            let updated = item.clone();
            let pending = prepare_deliverables_persist(&app);
            (updated, pending)
        }
    };

    if let Err(err_resp) = persist_pending(pending_del).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated_event)).into_response()
}

async fn update_deliverable_status(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateDeliverableStatusPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["general-calendar-edit", "general-deliverables-edit"]) {
        return err.into_response();
    }
    let (updated, pending_del) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let Some(&normalized_status) = VALID_DELIVERABLE_STATUSES
            .iter()
            .find(|s| s.eq_ignore_ascii_case(payload.status.trim()))
        else {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "INVALID_STATUS",
                    "message": "Status must be Pending, In Progress, or Completed."
                })),
            )
                .into_response();
        };

        let Some(idx) = app.deliverables.iter().position(|d| d.id == id) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Deliverable event not found."
                })),
            )
                .into_response();
        };

        let stamp = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let mut occ_handled = None;

        if app.deliverables[idx].recurrence.frequency != "none" {
            if let Some(ref occ) = payload.occurrence_date {
                let occ_trimmed = occ.trim();
                if !occ_trimmed.is_empty() {
                    if chrono::NaiveDate::parse_from_str(occ_trimmed, "%Y-%m-%d").is_err() {
                        return (
                            StatusCode::BAD_REQUEST,
                            Json(serde_json::json!({
                                "error": "INVALID_DATE",
                                "message": "occurrence_date must be formatted as YYYY-MM-DD."
                            })),
                        )
                            .into_response();
                    }
                    let item = &mut app.deliverables[idx];
                    if normalized_status == "Completed" {
                        if !item.completed_dates.iter().any(|d| d == occ_trimmed) {
                            item.completed_dates.push(occ_trimmed.to_string());
                        }
                    } else {
                        item.completed_dates.retain(|d| d != occ_trimmed);
                    }
                    item.updated_at = stamp.clone();
                    occ_handled = Some(item.clone());
                }
            }
        }

        let updated = if let Some(u) = occ_handled {
            u
        } else {
            let item = &mut app.deliverables[idx];
            item.status = normalized_status.to_string();
            item.updated_at = stamp;
            item.clone()
        };
        let pending = prepare_deliverables_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_del).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn delete_deliverable(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Query(query): Query<DeleteDeliverableQuery>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_any_subtab(&["general-calendar-edit", "general-deliverables-edit"]) {
        return err.into_response();
    }
    let (resp_json, pending_del) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let Some(idx) = app.deliverables.iter().position(|d| d.id == id) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Deliverable event not found."
                })),
            )
                .into_response();
        };

        let scope = query.scope.as_deref().unwrap_or("series").trim().to_lowercase();
        if scope == "single" && app.deliverables[idx].recurrence.frequency != "none" {
            let Some(ref raw_date) = query.date else {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "VALIDATION_ERROR",
                        "message": "Query parameter 'date' (YYYY-MM-DD) is required when scope=single."
                    })),
                )
                    .into_response();
            };
            let date_trimmed = raw_date.trim().to_string();
            if chrono::NaiveDate::parse_from_str(&date_trimmed, "%Y-%m-%d").is_err() {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "INVALID_DATE",
                        "message": "date must be formatted as YYYY-MM-DD."
                    })),
                )
                    .into_response();
            }
            if !app.deliverables[idx].excluded_dates.iter().any(|d| d == &date_trimmed) {
                app.deliverables[idx].excluded_dates.push(date_trimmed.clone());
            }
            app.deliverables[idx].completed_dates.retain(|d| d != &date_trimmed);
            app.deliverables[idx].updated_at = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
            let updated = app.deliverables[idx].clone();
            let pending = prepare_deliverables_persist(&app);
            (
                serde_json::json!({
                    "status": "excluded",
                    "id": updated.id,
                    "excluded_date": date_trimmed,
                    "event": updated
                }),
                pending,
            )
        } else {
            let removed = app.deliverables.remove(idx);
            let pending = prepare_deliverables_persist(&app);
            (
                serde_json::json!({
                    "status": "deleted",
                    "id": removed.id
                }),
                pending,
            )
        }
    };

    if let Err(err_resp) = persist_pending(pending_del).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(resp_json)).into_response()
}

// ==========================================
// General / Secretary Assigned Personnel Tasks
// ==========================================

const VALID_TASK_PRIORITIES: [&str; 3] = ["Low", "Medium", "High"];
const VALID_TASK_STATUSES: [&str; 2] = ["Pending", "Completed"];

fn is_calendar_secretary(user: &PersonnelAccount) -> bool {
    user.is_admin
        || user.is_secretary
        || user
            .allowed_subtabs
            .iter()
            .any(|s| s == "general-calendar-secretary")
}

fn parse_assigned_task_id(id: &str) -> Option<(u32, u32)> {
    let parts: Vec<&str> = id.trim().split('-').collect();
    if parts.len() == 4
        && parts[0].eq_ignore_ascii_case("SBU")
        && parts[1].eq_ignore_ascii_case("TSK")
    {
        let year = parts[2].parse::<u32>().ok()?;
        let seq = parts[3].parse::<u32>().ok()?;
        return Some((year, seq));
    }
    None
}

fn next_assigned_task_id(app: &mut AppState, year: u32) -> String {
    let existing_max = app
        .assigned_tasks
        .iter()
        .filter_map(|t| parse_assigned_task_id(&t.id))
        .filter(|(y, _)| *y == year)
        .map(|(_, seq)| seq)
        .max()
        .unwrap_or(0);

    let counter = app
        .assigned_task_sequence_counters
        .entry(year)
        .or_insert(0);
    let next_seq = (*counter).max(existing_max) + 1;
    *counter = next_seq;
    format!("SBU-TSK-{}-{:04}", year, next_seq)
}

fn prepare_assigned_tasks_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.assigned_tasks_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::AssignedTasks {
        pool: app.db_pool.clone(),
        path: app.assigned_tasks_store_path.clone(),
        snap: AssignedTasksStoreSnapshot {
            tasks: app.assigned_tasks.clone(),
            sequence_counters: app.assigned_task_sequence_counters.clone(),
        },
    })
}

fn load_assigned_tasks_store(app: &mut AppState, path: &PathBuf) {
    app.assigned_tasks_store_path = Some(path.clone());
    if let Ok(raw) = std::fs::read_to_string(path) {
        if let Ok(snapshot) = serde_json::from_str::<AssignedTasksStoreSnapshot>(&raw) {
            app.assigned_tasks = snapshot.tasks;
            app.assigned_task_sequence_counters = snapshot.sequence_counters;
        } else if let Ok(items) = serde_json::from_str::<Vec<AssignedTask>>(&raw) {
            app.assigned_tasks = items;
        }
    }
    for task in &mut app.assigned_tasks {
        if !task.status.eq_ignore_ascii_case("Completed") {
            task.status = "Pending".to_string();
            task.completed_at = None;
        } else {
            task.status = "Completed".to_string();
        }
        if let Some((yr, seq)) = parse_assigned_task_id(&task.id) {
            let entry = app.assigned_task_sequence_counters.entry(yr).or_insert(0);
            if seq > *entry {
                *entry = seq;
            }
        }
    }
}

fn validate_assigned_task_fields<'a>(
    app: &AppState,
    title: &str,
    assigned_to_user_id: &str,
    due_date: &str,
    priority: &str,
    status: &str,
) -> Result<(String, String, String, String, &'a str, &'a str), (StatusCode, Json<serde_json::Value>)>
{
    let clean_title = title.trim().to_string();
    if clean_title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Task title is required."
            })),
        ));
    }

    let assignee_id = assigned_to_user_id.trim();
    if assignee_id.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Assigned personnel is required."
            })),
        ));
    }

    let Some(assignee) = app
        .personnel_accounts
        .iter()
        .find(|u| u.id == assignee_id && u.is_active)
    else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_ASSIGNEE",
                "message": "Selected personnel account was not found or is inactive."
            })),
        ));
    };

    let clean_due = due_date.trim().to_string();
    if chrono::NaiveDate::parse_from_str(&clean_due, "%Y-%m-%d").is_err() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_DATE",
                "message": "due_date must be formatted as YYYY-MM-DD."
            })),
        ));
    }

    let prio_input = if priority.trim().is_empty() {
        "Medium"
    } else {
        priority.trim()
    };
    let Some(&norm_priority) = VALID_TASK_PRIORITIES
        .iter()
        .find(|p| p.eq_ignore_ascii_case(prio_input))
    else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_PRIORITY",
                "message": "Priority must be Low, Medium, or High."
            })),
        ));
    };

    let status_input = if status.trim().is_empty() {
        "Pending"
    } else {
        status.trim()
    };
    let Some(&norm_status) = VALID_TASK_STATUSES
        .iter()
        .find(|s| s.eq_ignore_ascii_case(status_input))
    else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "INVALID_STATUS",
                "message": "Status must be Pending or Completed."
            })),
        ));
    };

    Ok((
        clean_title,
        assignee.id.clone(),
        assignee.name.clone(),
        clean_due,
        norm_priority,
        norm_status,
    ))
}

async fn list_assigned_tasks(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if !is_calendar_secretary(&auth.0) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "Secretary or Administrator privileges are required to view all assigned tasks."
            })),
        )
            .into_response();
    }

    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let mut list = app.assigned_tasks.clone();
    list.sort_by(|a, b| {
        a.due_date
            .cmp(&b.due_date)
            .then_with(|| b.created_at.cmp(&a.created_at))
            .then_with(|| a.id.cmp(&b.id))
    });
    Json(list).into_response()
}

async fn list_my_assigned_tasks(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let mut list: Vec<AssignedTask> = app
        .assigned_tasks
        .iter()
        .filter(|t| t.assigned_to_user_id == auth.0.id)
        .cloned()
        .collect();
    list.sort_by(|a, b| {
        let a_done = a.status == "Completed";
        let b_done = b.status == "Completed";
        a_done
            .cmp(&b_done)
            .then_with(|| a.due_date.cmp(&b.due_date))
            .then_with(|| a.id.cmp(&b.id))
    });
    Json(list).into_response()
}

async fn create_assigned_task(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreateAssignedTaskPayload>,
) -> impl IntoResponse {
    if !is_calendar_secretary(&auth.0) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "Only the Secretary or Administrator can assign personnel tasks."
            })),
        )
            .into_response();
    }

    let (record, pending) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let (title, to_id, to_name, due_date, priority, status) =
            match validate_assigned_task_fields(
                &app,
                &payload.title,
                &payload.assigned_to_user_id,
                &payload.due_date,
                &payload.priority,
                &payload.status,
            ) {
                Ok(v) => v,
                Err(err) => return err.into_response(),
            };

        let now = chrono::Local::now();
        let stamp = now.format("%Y-%m-%d %H:%M:%S").to_string();
        let year = now.format("%Y").to_string().parse::<u32>().unwrap_or(2026);
        let id = next_assigned_task_id(&mut app, year);
        let completed_at = if status == "Completed" {
            Some(stamp.clone())
        } else {
            None
        };

        let clean_group_id = payload
            .group_id
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string);

        let record = AssignedTask {
            id,
            group_id: clean_group_id,
            title,
            description: payload.description.trim().to_string(),
            assigned_to_user_id: to_id,
            assigned_to_name: to_name,
            assigned_by_user_id: auth.0.id.clone(),
            assigned_by_name: auth.0.name.clone(),
            due_date,
            priority: priority.to_string(),
            status: status.to_string(),
            personnel_remarks: String::new(),
            created_at: stamp.clone(),
            updated_at: stamp,
            completed_at,
        };

        app.assigned_tasks.push(record.clone());
        let pending = prepare_assigned_tasks_persist(&app);
        (record, pending)
    };

    if let Err(err_resp) = persist_pending(pending).await {
        return err_resp.into_response();
    }
    (StatusCode::CREATED, Json(record)).into_response()
}

async fn update_assigned_task(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateAssignedTaskPayload>,
) -> impl IntoResponse {
    if !is_calendar_secretary(&auth.0) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "Only the Secretary or Administrator can edit assigned tasks."
            })),
        )
            .into_response();
    }

    let (updated, pending) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let (title, to_id, to_name, due_date, priority, status) =
            match validate_assigned_task_fields(
                &app,
                &payload.title,
                &payload.assigned_to_user_id,
                &payload.due_date,
                &payload.priority,
                &payload.status,
            ) {
                Ok(v) => v,
                Err(err) => return err.into_response(),
            };

        let Some(idx) = app.assigned_tasks.iter().position(|t| t.id == id) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Assigned task not found."
                })),
            )
                .into_response();
        };

        let stamp = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let item = &mut app.assigned_tasks[idx];
        item.title = title;
        item.description = payload.description.trim().to_string();
        if let Some(ref raw_group) = payload.group_id {
            let clean_group = raw_group.trim();
            item.group_id = if clean_group.is_empty() {
                None
            } else {
                Some(clean_group.to_string())
            };
        }
        item.assigned_to_user_id = to_id;
        item.assigned_to_name = to_name;
        item.due_date = due_date;
        item.priority = priority.to_string();
        item.status = status.to_string();
        if status == "Completed" {
            if item.completed_at.is_none() {
                item.completed_at = Some(stamp.clone());
            }
        } else {
            item.completed_at = None;
        }
        item.updated_at = stamp;

        let updated = item.clone();
        let pending = prepare_assigned_tasks_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn update_assigned_task_status(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateAssignedTaskStatusPayload>,
) -> impl IntoResponse {
    let (updated, pending) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let Some(idx) = app.assigned_tasks.iter().position(|t| t.id == id) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Assigned task not found."
                })),
            )
                .into_response();
        };

        let is_secretary = is_calendar_secretary(&auth.0);
        let is_assignee = app.assigned_tasks[idx].assigned_to_user_id == auth.0.id;
        if !is_assignee && !is_secretary {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "Only the assigned personnel or Secretary can update this task."
                })),
            )
                .into_response();
        }

        if payload.status.is_some() && !is_secretary {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "Only the Secretary or Administrator can change task status."
                })),
            )
                .into_response();
        }

        let next_status = if let Some(ref raw_status) = payload.status {
            let Some(&norm_status) = VALID_TASK_STATUSES
                .iter()
                .find(|s| s.eq_ignore_ascii_case(raw_status.trim()))
            else {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "INVALID_STATUS",
                        "message": "Status must be Pending or Completed."
                    })),
                )
                    .into_response();
            };
            Some(norm_status)
        } else {
            None
        };

        let stamp = chrono::Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
        let item = &mut app.assigned_tasks[idx];
        if let Some(norm_status) = next_status {
            item.status = norm_status.to_string();
            if norm_status == "Completed" {
                if item.completed_at.is_none() {
                    item.completed_at = Some(stamp.clone());
                }
            } else {
                item.completed_at = None;
            }
        }
        if let Some(ref remarks) = payload.personnel_remarks {
            item.personnel_remarks = remarks.trim().to_string();
        }
        item.updated_at = stamp;

        let updated = item.clone();
        let pending = prepare_assigned_tasks_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn delete_assigned_task(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
) -> impl IntoResponse {
    if !is_calendar_secretary(&auth.0) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "Only the Secretary or Administrator can delete assigned tasks."
            })),
        )
            .into_response();
    }

    let (removed_id, pending) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let Some(pos) = app.assigned_tasks.iter().position(|t| t.id == id) else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": "Assigned task not found."
                })),
            )
                .into_response();
        };
        let removed = app.assigned_tasks.remove(pos);
        let pending = prepare_assigned_tasks_persist(&app);
        (removed.id, pending)
    };

    if let Err(err_resp) = persist_pending(pending).await {
        return err_resp.into_response();
    }
    (
        StatusCode::OK,
        Json(serde_json::json!({
            "status": "deleted",
            "id": removed_id
        })),
    )
        .into_response()
}

// ==========================================
// Requests & Approvals Handlers (Module B)
// ==========================================

#[derive(Deserialize)]
struct TravelAllowanceListQuery {
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    search: Option<String>,
}

async fn get_allowance_rates(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> impl IntoResponse {
    if let Err(err) = auth.require_admin() {
        return err.into_response();
    }
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Json(app.allowance_rate_config.clone()).into_response()
}

async fn update_allowance_rates(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<UpdateAllowanceRateConfigPayload>,
) -> impl IntoResponse {
    if let Err(err) = auth.require_admin() {
        return err.into_response();
    }
    let actor = auth.0;
    let (updated, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        if !payload.base_daily_rate.is_finite() || payload.base_daily_rate <= 0.0 {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Base daily allowance rate must be greater than ₱0.00."
            })),
        )
            .into_response();
    }
    if !payload.overnight_multiplier.is_finite()
        || payload.overnight_multiplier < 1.0
        || payload.overnight_multiplier > 10.0
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Overnight multiplier must be between 1.00× and 10.00×."
            })),
        )
            .into_response();
    }
    if !payload.via_gensan_multiplier.is_finite()
        || payload.via_gensan_multiplier < 1.0
        || payload.via_gensan_multiplier > 10.0
    {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Via General Santos multiplier must be between 1.00× and 10.00×."
            })),
        )
            .into_response();
    }

    let mut clean_locations = Vec::new();
    for (idx, loc) in payload.location_multipliers.iter().enumerate() {
        let name = loc.location_name.trim().to_string();
        if name.is_empty() {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "Each location multiplier rule must have a municipality or barangay name."
                })),
            )
                .into_response();
        }
        if !loc.multiplier.is_finite() || loc.multiplier < 1.0 || loc.multiplier > 10.0 {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": format!("Location multiplier for '{}' must be between 1.00× and 10.00×.", name)
                })),
            )
                .into_response();
        }
        clean_locations.push(LocationRateMultiplier {
            id: loc
                .id
                .clone()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| format!("LOC-{:02}", idx + 1)),
            location_name: name,
            multiplier: round_currency(loc.multiplier),
            notes: loc.notes.trim().to_string(),
        });
    }

    let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
    app.allowance_rate_config = AllowanceRateConfig {
        base_daily_rate: round_currency(payload.base_daily_rate),
        overnight_multiplier: round_currency(payload.overnight_multiplier),
        via_gensan_multiplier: round_currency(payload.via_gensan_multiplier),
        location_multipliers: clean_locations,
        updated_at: now_str,
        updated_by: actor.name,
    };
        let updated = app.allowance_rate_config.clone();
        let pending = prepare_field_travel_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

fn can_view_travel_request(actor: &PersonnelAccount, req: &TravelAllowanceRequest) -> bool {
    if actor.is_admin {
        return true;
    }
    if is_self_request_actor(actor, req) {
        return true;
    }
    // Approvers see submitted/routed requests (never other coordinators' private Drafts)
    can_approve_ta(actor) && req.status != "Draft"
}

async fn list_travel_requests(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Query(query): Query<TravelAllowanceListQuery>,
) -> impl IntoResponse {
    let actor = auth.0;
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let has_access = actor.is_admin
        || actor.allowed_subtabs.iter().any(|s| {
            s == "req-travel-allowance"
                || s == "req-travel-allowance-approve"
                || s == "tech-travels"
        });
    if !has_access {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "Your account does not have access to Travel Allowance Requests."
            })),
        )
            .into_response();
    }

    let status_filter = query
        .status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case("all"));
    let search = query
        .search
        .as_deref()
        .map(|s| s.trim().to_lowercase())
        .unwrap_or_default();

    let list: Vec<TravelAllowanceRequest> = app
        .travel_requests
        .iter()
        .filter(|r| {
            if !can_view_travel_request(&actor, r) {
                return false;
            }
            if let Some(st) = status_filter {
                if !r.status.eq_ignore_ascii_case(st) {
                    return false;
                }
            }
            if !search.is_empty() {
                let m_id = r.id.to_lowercase().contains(&search)
                    || r.ta_id.to_lowercase().contains(&search);
                let m_tr = r
                    .travel_id
                    .as_deref()
                    .unwrap_or("")
                    .to_lowercase()
                    .contains(&search);
                let m_coord = r.coordinator_name.to_lowercase().contains(&search)
                    || r.personnel.to_lowercase().contains(&search);
                let m_dest = r.destination.to_lowercase().contains(&search);
                let m_purpose = r.purpose.to_lowercase().contains(&search);
                if !m_id && !m_tr && !m_coord && !m_dest && !m_purpose {
                    return false;
                }
            }
            true
        })
        .cloned()
        .collect();
    (StatusCode::OK, Json(list)).into_response()
}

async fn get_travel_request(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let actor = auth.0;
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let Some(req) = app
        .travel_requests
        .iter()
        .find(|r| r.id.eq_ignore_ascii_case(&id) || r.ta_id.eq_ignore_ascii_case(&id))
    else {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({
                "error": "NOT_FOUND",
                "message": format!("Travel Allowance Request '{}' not found.", id)
            })),
        )
            .into_response();
    };
    if !can_view_travel_request(&actor, req) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "You do not have permission to view this Travel Allowance Request."
            })),
        )
            .into_response();
    }
    (StatusCode::OK, Json(req.clone())).into_response()
}

fn validate_incidental_fund(
    incidental: &IncidentalFundRequest,
    is_submit: bool,
) -> Result<IncidentalFundRequest, (StatusCode, Json<serde_json::Value>)> {
    if !incidental.has_incidental {
        return Ok(IncidentalFundRequest {
            has_incidental: false,
            purpose: String::new(),
            requested_amount: 0.0,
            remarks: String::new(),
        });
    }

    let purpose = incidental.purpose.trim().to_string();
    let remarks = incidental.remarks.trim().to_string();
    if is_submit && purpose.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Purpose of Incidental Fund is required when requesting an Incidental Fund."
            })),
        ));
    }
    if !incidental.requested_amount.is_finite()
        || (is_submit && incidental.requested_amount <= 0.0)
        || incidental.requested_amount < 0.0
    {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Incidental Fund Requested Amount must be greater than ₱0.00."
            })),
        ));
    }

    Ok(IncidentalFundRequest {
        has_incidental: true,
        purpose,
        requested_amount: round_currency(incidental.requested_amount),
        remarks,
    })
}

async fn create_travel_request(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreateTravelAllowanceRequestPayload>,
) -> impl IntoResponse {
    let actor = auth.0;
    let created_opt = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        if !actor.is_admin
            && !actor.allowed_subtabs.iter().any(|s| s == "req-travel-allowance" || s == "tech-travels")
        {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "Your account does not have permission to file Travel Allowance Requests."
                })),
            )
                .into_response();
        }

        if let Some(ref tid) = payload.travel_id {
        let key = tid.trim();
        if !key.is_empty() {
            let Some(idx) = app
                .travel_schedules
                .iter()
                .position(|s| s.travel_id.eq_ignore_ascii_case(key) || s.id.eq_ignore_ascii_case(key))
            else {
                return (
                    StatusCode::NOT_FOUND,
                    Json(serde_json::json!({
                        "error": "NOT_FOUND",
                        "message": format!("Travel schedule '{}' was not found.", key)
                    })),
                )
                    .into_response();
            };

            let sched = app.travel_schedules[idx].clone();
            if sched.status != "Saved - Awaiting Travel Allowance Request" {
                return (
                    StatusCode::CONFLICT,
                    Json(serde_json::json!({
                        "error": "INELIGIBLE_TRAVEL_STATUS",
                        "message": format!(
                            "Travel schedule '{}' has status '{}' and cannot be linked. Only schedules in 'Saved - Awaiting Travel Allowance Request' status are eligible.",
                            sched.travel_id, sched.status
                        )
                    })),
                )
                    .into_response();
            }
            if sched.linked_allowance_request_id.is_some() {
                return (
                    StatusCode::CONFLICT,
                    Json(serde_json::json!({
                        "error": "ALREADY_LINKED",
                        "message": format!("Travel schedule '{}' is already linked to a Travel Allowance Request.", sched.travel_id)
                    })),
                )
                    .into_response();
            }
            if !actor.is_admin
                && !sched.coordinator_username.eq_ignore_ascii_case(&actor.username)
                && sched.coordinator_id != actor.id
            {
                return (
                    StatusCode::FORBIDDEN,
                    Json(serde_json::json!({
                        "error": "FORBIDDEN",
                        "message": "You can only create a Travel Allowance Request for your own saved travel schedule."
                    })),
                )
                    .into_response();
            }

            // Legacy minimal payload fallback if daily_allowances is empty and amount > 0 without route details
            let is_legacy_minimal = payload.daily_allowances.is_empty()
                && payload.amount > 0.0
                && !payload.submit
                && payload.route_details.trim().is_empty();
            if is_legacy_minimal {
                return match link_schedule_to_new_allowance_request(
                    &mut app,
                    idx,
                    payload.amount,
                    payload.remarks,
                ) {
                    Ok((_, req)) => (StatusCode::CREATED, Json(req)).into_response(),
                    Err(err) => err.into_response(),
                };
            }

            let transport = payload
                .transportation
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or(sched.transportation.as_str())
                .to_string();
            let route_details = payload.route_details.trim().to_string();
            let other_travel_details = payload.other_travel_details.trim().to_string();

            if payload.submit && (transport.is_empty() || route_details.is_empty()) {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "VALIDATION_ERROR",
                        "message": "Mode of Transportation and Route / Travel Details are required before submitting."
                    })),
                )
                    .into_response();
            }

            let incidental_fund = match validate_incidental_fund(&payload.incidental_fund, payload.submit) {
                Ok(v) => v,
                Err(err) => return err.into_response(),
            };

            let year = chrono::Local::now().format("%Y").to_string().parse::<u32>().unwrap_or(2026);
            let ta_id = next_travel_allowance_number(&mut app, year);
            let daily_allowances = match build_daily_allowances_from_schedule(
                &ta_id,
                &sched,
                &app.allowance_rate_config,
                payload.via_gensan,
                &payload.daily_allowances,
            ) {
                Ok(rows) => rows,
                Err(err) => return err.into_response(),
            };
            let daily_allowance_total = round_currency(
                daily_allowances.iter().map(|d| d.requested_amount).sum(),
            );
            let grand_total = round_currency(daily_allowance_total + incidental_fund.requested_amount);

            if payload.submit && grand_total <= 0.0 {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "VALIDATION_ERROR",
                        "message": "Overall Total Requested must be greater than ₱0.00 to submit."
                    })),
                )
                    .into_response();
            }

            let mut seen_bgy = Vec::new();
            for item in &sched.itinerary_items {
                if !seen_bgy.iter().any(|b: &String| b.eq_ignore_ascii_case(&item.barangay)) {
                    seen_bgy.push(item.barangay.clone());
                }
            }
            let destination = if seen_bgy.is_empty() {
                "Field Coverage Area".to_string()
            } else {
                seen_bgy.join("; ")
            };

            let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
            let target_status = if payload.submit {
                "For Approval".to_string()
            } else {
                "Draft".to_string()
            };
            let log_action = if payload.submit {
                "Submitted".to_string()
            } else {
                "Created Draft".to_string()
            };

            let mut sched_snapshot = sched.clone();
            sort_itinerary_chronologically(&mut sched_snapshot.itinerary_items);

            let new_request = TravelAllowanceRequest {
                id: ta_id.clone(),
                ta_id: ta_id.clone(),
                travel_id: Some(sched.travel_id.clone()),
                coordinator_id: sched.coordinator_id.clone(),
                coordinator_username: sched.coordinator_username.clone(),
                coordinator_name: sched.coordinator_name.clone(),
                personnel: sched.coordinator_name.clone(),
                destination,
                departure_date: sched.start_date.clone(),
                return_date: sched.end_date.clone(),
                purpose: sched.general_purpose.clone(),
                project_batch: Some(sched.default_project_batch.clone()),
                transportation: Some(transport),
                remarks: payload.remarks.map(|r| r.trim().to_string()).filter(|r| !r.is_empty()),
                via_gensan: payload.via_gensan,
                route_details,
                other_travel_details,
                schedule_snapshot: Some(sched_snapshot),
                daily_allowances,
                daily_allowance_total,
                incidental_fund,
                grand_total,
                amount: grand_total,
                status: target_status.clone(),
                version: 1,
                approval_logs: vec![TravelApprovalLogEntry {
                    id: format!("ALOG-{}-1", ta_id),
                    ta_id: ta_id.clone(),
                    version: 1,
                    action: log_action,
                    from_status: "New".to_string(),
                    to_status: target_status,
                    actor_username: actor.username.clone(),
                    actor_name: actor.name.clone(),
                    remarks: if payload.submit {
                        "Submitted travel allowance request for approval.".to_string()
                    } else {
                        "Saved travel allowance request as draft.".to_string()
                    },
                    timestamp: now_str.clone(),
                }],
                created_by_id: actor.id.clone(),
                created_by_username: actor.username.clone(),
                created_by_name: actor.name.clone(),
                created_at: now_str.clone(),
                updated_at: now_str.clone(),
                submitted_at: if payload.submit { Some(now_str.clone()) } else { None },
                approved_at: None,
                approved_by: None,
                reviewed_by: None,
            };

            app.travel_requests.insert(0, new_request.clone());
            let updated_sched = &mut app.travel_schedules[idx];
            updated_sched.status = "Linked to Travel Allowance Request".to_string();
            updated_sched.linked_allowance_request_id = Some(ta_id);
            updated_sched.updated_at = now_str;
            let pending = prepare_field_travel_persist(&app);
            Some((new_request, pending))
        } else {
            None
        }
    } else {
        None
    }
    };

    if let Some((new_request, pending_travel)) = created_opt {
        if let Err(err_resp) = persist_pending(pending_travel).await {
            return err_resp.into_response();
        }
        return (StatusCode::CREATED, Json(new_request)).into_response();
    }

    (
        StatusCode::BAD_REQUEST,
        Json(serde_json::json!({
            "error": "TRAVEL_ID_REQUIRED",
            "message": "A valid Travel Transaction Number (SBU-TR-YYYY-XXXX) in 'Saved - Awaiting Travel Allowance Request' status is required."
        })),
    )
        .into_response()
}

async fn update_travel_request(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateTravelAllowanceRequestPayload>,
) -> impl IntoResponse {
    let actor = auth.0;
    let (updated, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let Some(idx) = app
        .travel_requests
        .iter()
        .position(|r| r.id.eq_ignore_ascii_case(&id) || r.ta_id.eq_ignore_ascii_case(&id))
    else {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({
                "error": "NOT_FOUND",
                "message": format!("Travel Allowance Request '{}' not found.", id)
            })),
        )
            .into_response();
    };

    let existing = app.travel_requests[idx].clone();
    if !actor.is_admin && !is_self_request_actor(&actor, &existing) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "You can only edit your own Draft or Returned Travel Allowance Requests."
            })),
        )
            .into_response();
    }

    if existing.status != "Draft" && existing.status != "Returned for Revision" {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "IMMUTABLE_REQUEST_STATUS",
                "message": format!(
                    "Request '{}' has status '{}' and cannot be edited. Only Draft or Returned for Revision requests are editable.",
                    existing.id, existing.status
                )
            })),
        )
            .into_response();
    }

    let transport = payload
        .transportation
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| existing.transportation.clone())
        .unwrap_or_default();
    let route_details = payload.route_details.trim().to_string();
    let other_travel_details = payload.other_travel_details.trim().to_string();

    if payload.submit && (transport.is_empty() || route_details.is_empty()) {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Mode of Transportation and Route / Travel Details are required before submitting."
            })),
        )
            .into_response();
    }

    let incidental_fund = match validate_incidental_fund(&payload.incidental_fund, payload.submit) {
        Ok(v) => v,
        Err(err) => return err.into_response(),
    };

    let linked_sched = existing.travel_id.as_deref().and_then(|tid| {
        app.travel_schedules
            .iter()
            .find(|s| s.travel_id.eq_ignore_ascii_case(tid))
            .cloned()
    }).or_else(|| existing.schedule_snapshot.clone());

    let daily_allowances = if let Some(ref sched) = linked_sched {
        match build_daily_allowances_from_schedule(
            &existing.id,
            sched,
            &app.allowance_rate_config,
            payload.via_gensan,
            &payload.daily_allowances,
        ) {
            Ok(rows) => rows,
            Err(err) => return err.into_response(),
        }
    } else {
        // Fallback for standalone seed items without linked SBU-TR
        let mut updated_rows = existing.daily_allowances.clone();
        for row in &mut updated_rows {
            let (loc_mult, policy) = compute_policy_daily_amount(
                &app.allowance_rate_config,
                &row.barangays,
                row.is_overnight,
                payload.via_gensan,
            );
            row.location_multiplier = loc_mult;
            row.policy_computed_amount = policy;
            if let Some(ov) = payload.daily_allowances.iter().find(|o| o.visit_date == row.visit_date) {
                if !ov.requested_amount.is_finite() || ov.requested_amount < 0.0 {
                    return (
                        StatusCode::BAD_REQUEST,
                        Json(serde_json::json!({
                            "error": "VALIDATION_ERROR",
                            "message": format!("Requested allowance for {} must be ₱0.00 or greater.", row.visit_date)
                        })),
                    )
                        .into_response();
                }
                row.requested_amount = round_currency(ov.requested_amount);
                row.remarks = ov.remarks.trim().to_string();
            }
        }
        updated_rows
    };

    let daily_allowance_total = round_currency(
        daily_allowances.iter().map(|d| d.requested_amount).sum(),
    );
    let grand_total = round_currency(daily_allowance_total + incidental_fund.requested_amount);

    if payload.submit && grand_total <= 0.0 {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "VALIDATION_ERROR",
                "message": "Overall Total Requested must be greater than ₱0.00 to submit."
            })),
        )
            .into_response();
    }

    let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
    let was_returned = existing.status == "Returned for Revision";
    let next_status = if !payload.submit {
        existing.status.clone()
    } else if was_returned {
        "Resubmitted".to_string()
    } else {
        "For Approval".to_string()
    };

    let next_version = if payload.submit && was_returned {
        existing.version + 1
    } else {
        existing.version
    };

    let log_action = if !payload.submit {
        "Updated Draft".to_string()
    } else if was_returned {
        "Resubmitted".to_string()
    } else {
        "Submitted".to_string()
    };

    let mut updated = existing.clone();
    updated.transportation = Some(transport);
    updated.via_gensan = payload.via_gensan;
    updated.route_details = route_details;
    updated.other_travel_details = other_travel_details;
    if let Some(r) = payload.remarks {
        let trimmed = r.trim().to_string();
        updated.remarks = if trimmed.is_empty() { None } else { Some(trimmed) };
    }
    if let Some(mut snap) = linked_sched {
        sort_itinerary_chronologically(&mut snap.itinerary_items);
        updated.schedule_snapshot = Some(snap);
    }
    updated.daily_allowances = daily_allowances;
    updated.daily_allowance_total = daily_allowance_total;
    updated.incidental_fund = incidental_fund;
    updated.grand_total = grand_total;
    updated.amount = grand_total;
    updated.status = next_status.clone();
    updated.version = next_version;
    updated.updated_at = now_str.clone();
    if payload.submit {
        updated.submitted_at = Some(now_str.clone());
    }

    updated.approval_logs.insert(
        0,
        TravelApprovalLogEntry {
            id: format!("ALOG-{}-{}", updated.id, updated.approval_logs.len() + 1),
            ta_id: updated.id.clone(),
            version: next_version,
            action: log_action,
            from_status: existing.status,
            to_status: next_status,
            actor_username: actor.username,
            actor_name: actor.name,
            remarks: if payload.submit && was_returned {
                "Revised and resubmitted for approval.".to_string()
            } else if payload.submit {
                "Submitted for approval.".to_string()
            } else {
                "Saved draft changes.".to_string()
            },
            timestamp: now_str,
        },
    );

        app.travel_requests[idx] = updated.clone();
        let pending = prepare_field_travel_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn decide_travel_request(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<DecideTravelAllowancePayload>,
) -> impl IntoResponse {
    let actor = auth.0;
    let (updated, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        if !can_approve_ta(&actor) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "FORBIDDEN",
                "message": "Your account does not have Travel Allowance Approver privileges."
            })),
        )
            .into_response();
    }

    let Some(idx) = app
        .travel_requests
        .iter()
        .position(|r| r.id.eq_ignore_ascii_case(&id) || r.ta_id.eq_ignore_ascii_case(&id))
    else {
        return (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({
                "error": "NOT_FOUND",
                "message": format!("Travel Allowance Request '{}' not found.", id)
            })),
        )
            .into_response();
    };

    let existing = app.travel_requests[idx].clone();
    if is_self_request_actor(&actor, &existing) {
        return (
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({
                "error": "SELF_APPROVAL_FORBIDDEN",
                "message": "Coordinators cannot approve, disapprove, or return their own Travel Allowance Requests."
            })),
        )
            .into_response();
    }

    if existing.status != "For Approval" && existing.status != "Resubmitted" {
        return (
            StatusCode::CONFLICT,
            Json(serde_json::json!({
                "error": "INVALID_STATUS_TRANSITION",
                "message": format!(
                    "Cannot decide on request '{}' with status '{}'. Only requests in 'For Approval' or 'Resubmitted' status can be reviewed.",
                    existing.id, existing.status
                )
            })),
        )
            .into_response();
    }

    let decision = payload.decision.trim().to_lowercase();
    let remarks = payload.remarks.trim().to_string();

    if decision == "approve" || decision == "approved" {
        if let Some(ref tid) = existing.travel_id {
            if let Some(sched) = app
                .travel_schedules
                .iter()
                .find(|s| s.travel_id.eq_ignore_ascii_case(tid))
            {
                if sched.status == "Cancelled" {
                    return (
                        StatusCode::CONFLICT,
                        Json(serde_json::json!({
                            "error": "LINKED_SCHEDULE_CANCELLED",
                            "message": format!(
                                "Cannot approve request '{}' because linked schedule '{}' is Cancelled.",
                                existing.id, sched.travel_id
                            )
                        })),
                    )
                        .into_response();
                }
                if sched.status == "Amended" {
                    let snapshot_matches = existing
                        .schedule_snapshot
                        .as_ref()
                        .map(|snap| {
                            snap.amendment_logs.len() == sched.amendment_logs.len()
                                && snap.start_date == sched.start_date
                                && snap.end_date == sched.end_date
                                && snap.transportation == sched.transportation
                                && snap.itinerary_items.len() == sched.itinerary_items.len()
                        })
                        .unwrap_or(false);
                    if !snapshot_matches {
                        return (
                            StatusCode::CONFLICT,
                            Json(serde_json::json!({
                                "error": "LINKED_SCHEDULE_AMENDED",
                                "message": format!(
                                    "Linked schedule '{}' was amended after this submission. Return the request for revision so daily allowances re-sync before approval.",
                                    sched.travel_id
                                )
                            })),
                        )
                            .into_response();
                    }
                }
            }
        }
    }

    let (action_label, next_status) = match decision.as_str() {
        "approve" | "approved" => ("Approved", "Approved"),
        "disapprove" | "disapproved" => {
            if remarks.is_empty() {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "REMARKS_REQUIRED",
                        "message": "Remarks are mandatory when disapproving a Travel Allowance Request."
                    })),
                )
                    .into_response();
            }
            ("Disapproved", "Disapproved")
        }
        "return" | "return_for_revision" | "returned" => {
            if remarks.is_empty() {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({
                        "error": "REMARKS_REQUIRED",
                        "message": "Remarks are mandatory when returning a Travel Allowance Request for revision."
                    })),
                )
                    .into_response();
            }
            ("Returned for Revision", "Returned for Revision")
        }
        _ => {
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": "VALIDATION_ERROR",
                    "message": "Invalid decision. Expected 'approve', 'disapprove', or 'return'."
                })),
            )
                .into_response();
        }
    };

    let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
    let mut updated = existing.clone();
    updated.status = next_status.to_string();
    updated.updated_at = now_str.clone();
    updated.reviewed_by = Some(actor.name.clone());
    if next_status == "Approved" {
        updated.approved_at = Some(now_str.clone());
        updated.approved_by = Some(actor.name.clone());
    }

    updated.approval_logs.insert(
        0,
        TravelApprovalLogEntry {
            id: format!("ALOG-{}-{}", updated.id, updated.approval_logs.len() + 1),
            ta_id: updated.id.clone(),
            version: updated.version,
            action: action_label.to_string(),
            from_status: existing.status,
            to_status: next_status.to_string(),
            actor_username: actor.username,
            actor_name: actor.name,
            remarks: if remarks.is_empty() {
                "Approved travel allowance request.".to_string()
            } else {
                remarks
            },
            timestamp: now_str,
        },
    );

        app.travel_requests[idx] = updated.clone();
        let pending = prepare_field_travel_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn cancel_travel_request(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<CancelTravelAllowancePayload>,
) -> impl IntoResponse {
    let actor = auth.0;
    let (updated, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let Some(idx) = app
            .travel_requests
            .iter()
            .position(|r| r.id.eq_ignore_ascii_case(&id) || r.ta_id.eq_ignore_ascii_case(&id))
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": format!("Travel Allowance Request '{}' not found.", id)
                })),
            )
                .into_response();
        };

        let existing = app.travel_requests[idx].clone();
        if !actor.is_admin && !is_self_request_actor(&actor, &existing) {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "You can only cancel your own unapproved Travel Allowance Requests."
                })),
            )
                .into_response();
        }

        if existing.status == "Approved" {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "APPROVED_CANNOT_CANCEL",
                    "message": "Approved Travel Allowance Requests cannot be cancelled."
                })),
            )
                .into_response();
        }
        if existing.status == "Cancelled" {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "ALREADY_CANCELLED",
                    "message": "This Travel Allowance Request is already cancelled."
                })),
            )
                .into_response();
        }

        let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
        let reason = payload.reason.trim().to_string();

        // Release any linked SBU-TR schedule back to Saved - Awaiting Travel Allowance Request (unless schedule itself was cancelled)
        if let Some(ref linked_tid) = existing.travel_id {
            if let Some(sched) = app
                .travel_schedules
                .iter_mut()
                .find(|s| s.travel_id.eq_ignore_ascii_case(linked_tid))
            {
                if sched.status != "Cancelled"
                    && sched.linked_allowance_request_id.as_deref() == Some(existing.id.as_str())
                {
                    sched.status = "Saved - Awaiting Travel Allowance Request".to_string();
                    sched.linked_allowance_request_id = None;
                    sched.updated_at = now_str.clone();
                }
            }
        }

        let mut updated = existing.clone();
        updated.status = "Cancelled".to_string();
        updated.updated_at = now_str.clone();
        updated.approval_logs.insert(
            0,
            TravelApprovalLogEntry {
                id: format!("ALOG-{}-{}", updated.id, updated.approval_logs.len() + 1),
                ta_id: updated.id.clone(),
                version: updated.version,
                action: "Cancelled".to_string(),
                from_status: existing.status,
                to_status: "Cancelled".to_string(),
                actor_username: actor.username,
                actor_name: actor.name,
                remarks: if reason.is_empty() {
                    "Cancelled unapproved request and released linked Travel Schedule.".to_string()
                } else {
                    reason
                },
                timestamp: now_str,
            },
        );

        app.travel_requests[idx] = updated.clone();
        let pending = prepare_field_travel_persist(&app);
        (updated, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (StatusCode::OK, Json(updated)).into_response()
}

async fn delete_travel_request(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    let actor = auth.0;
    let (deleted_id, released_travel_id, pending_travel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        if let Err(err) = verify_admin_delete_password(&app, &actor, &headers, &body) {
            return err.into_response();
        }

        let Some(idx) = app
            .travel_requests
            .iter()
            .position(|r| r.id.eq_ignore_ascii_case(&id) || r.ta_id.eq_ignore_ascii_case(&id))
        else {
            return (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({
                    "error": "NOT_FOUND",
                    "message": format!("Travel Allowance Request '{}' not found.", id)
                })),
            )
                .into_response();
        };

        let existing = app.travel_requests[idx].clone();
        if !actor.is_admin && !is_self_request_actor(&actor, &existing) {
            return (
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "You can only delete your own unapproved Travel Allowance Requests."
                })),
            )
                .into_response();
        }

        if existing.status == "Approved" && !actor.is_admin {
            return (
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": "APPROVED_CANNOT_DELETE",
                    "message": "Approved Travel Allowance Requests can only be deleted by an Administrator."
                })),
            )
                .into_response();
        }

        let now_str = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
        // Release any linked SBU-TR schedule back to Saved - Awaiting Travel Allowance Request (unless schedule itself was cancelled)
        if let Some(ref linked_tid) = existing.travel_id {
            if let Some(sched) = app
                .travel_schedules
                .iter_mut()
                .find(|s| s.travel_id.eq_ignore_ascii_case(linked_tid))
            {
                if sched.linked_allowance_request_id.as_deref() == Some(existing.id.as_str()) {
                    sched.linked_allowance_request_id = None;
                    if sched.status == "Linked to Travel Allowance Request" {
                        sched.status = "Saved - Awaiting Travel Allowance Request".to_string();
                    }
                    sched.updated_at = now_str;
                }
            }
        }

        app.travel_requests.remove(idx);
        // Do NOT decrement ta_sequence_counters so SBU-TA-YYYY-XXXX numbers are never reused.
        let pending = prepare_field_travel_persist(&app);
        (existing.id, existing.travel_id, pending)
    };

    if let Err(err_resp) = persist_pending(pending_travel).await {
        return err_resp.into_response();
    }
    (
        StatusCode::OK,
        Json(serde_json::json!({
            "deleted": true,
            "id": deleted_id,
            "released_travel_id": released_travel_id
        })),
    )
        .into_response()
}

// ==========================================
// Authentication & Personnel Handlers
// ==========================================

fn resolve_data_dir() -> PathBuf {
    storage::resolve_data_dir()
}

fn build_personnel_snapshot(app: &AppState) -> PersonnelStoreSnapshot {
    PersonnelStoreSnapshot {
        personnel_accounts: app
            .personnel_accounts
            .iter()
            .map(|acc| StoredPersonnelRecord {
                id: acc.id.clone(),
                name: acc.name.clone(),
                username: acc.username.clone(),
                password_hash: acc.password.clone(),
                personnel_type: acc.personnel_type.clone(),
                contact: acc.contact.clone(),
                allowed_subtabs: acc.allowed_subtabs.clone(),
                is_admin: acc.is_admin,
                is_secretary: acc.is_secretary,
                is_active: acc.is_active,
                created_at: acc.created_at.clone(),
            })
            .collect(),
    }
}

fn prepare_personnel_persist(app: &AppState) -> Option<PendingWrite> {
    if app.db_pool.is_none() && app.personnel_store_path.is_none() {
        return None;
    }
    Some(PendingWrite::PersonnelAccounts {
        pool: app.db_pool.clone(),
        path: app.personnel_store_path.clone(),
        items: app.personnel_accounts.clone(),
        json_snap: build_personnel_snapshot(app),
    })
}

#[cfg(test)]
fn persist_personnel_store(app: &AppState) {
    let Some(ref path) = app.personnel_store_path else {
        return;
    };
    let snapshot = build_personnel_snapshot(app);
    if let Err(err) = storage::atomic_write_json_sync(path, &snapshot) {
        eprintln!(
            "[storage] Failed to persist personnel store '{}': {}",
            path.display(),
            err
        );
    }
}

fn load_personnel_store(app: &mut AppState, path: &PathBuf) -> Result<(), String> {
    app.personnel_store_path = Some(path.clone());
    if !path.exists() { return Ok(()); }
    let raw = std::fs::read_to_string(path).map_err(|_| "Cannot read legacy personnel store. Check its path and permissions.")?;
    let snapshot: PersonnelStoreSnapshot = serde_json::from_str(&raw)
        .map_err(|_| "Invalid legacy personnel JSON. Restore a valid backup; no demo accounts were substituted.")?;
    let mut ids = std::collections::HashSet::new();
    let mut usernames = std::collections::HashSet::new();
    let mut loaded = Vec::with_capacity(snapshot.personnel_accounts.len());
    for rec in snapshot.personnel_accounts {
        if rec.id.trim().is_empty() || rec.username.trim().is_empty()
            || !ids.insert(rec.id.clone()) || !usernames.insert(rec.username.trim().to_lowercase()) {
            return Err("Legacy personnel IDs and usernames must be nonempty and unique. Import cancelled.".into());
        }
        let password = if rec.password_hash.is_empty() { String::new() }
            else if auth::is_argon2_hash(&rec.password_hash) {
                argon2::PasswordHash::new(&rec.password_hash).map_err(|_| "Invalid Argon2 hash in legacy personnel store.")?;
                rec.password_hash
            } else { auth::hash_password(&rec.password_hash).map_err(|_| "Cannot hash legacy password; import cancelled.")? };
        let is_secretary = rec.is_secretary || rec.allowed_subtabs.iter().any(|s| s == "general-calendar-secretary");
        loaded.push(PersonnelAccount { id: rec.id, name: rec.name, username: rec.username,
            has_password: !password.is_empty(), password, personnel_type: rec.personnel_type,
            contact: rec.contact, allowed_subtabs: rec.allowed_subtabs, is_admin: rec.is_admin,
            is_secretary, is_active: rec.is_active, created_at: rec.created_at });
    }
    // Upgrade plaintext only in memory for the transactional SQLite import. Leave source JSON intact.
    app.personnel_accounts = loaded;
    Ok(())
}

fn to_auth_me(user: &PersonnelAccount) -> AuthMeResponse {
    AuthMeResponse {
        id: user.id.clone(),
        username: user.username.clone(),
        name: user.name.clone(),
        role: if user.is_admin {
            "Admin".to_string()
        } else {
            user.personnel_type.clone()
        },
        personnel_type: user.personnel_type.clone(),
        contact: user.contact.clone(),
        is_admin: user.is_admin,
        is_secretary: is_calendar_secretary(user) && !user.is_admin || user.is_secretary,
        is_active: user.is_active,
        has_password: user.has_password,
        created_at: user.created_at.clone(),
        allowed_subtabs: user.allowed_subtabs.clone(),
    }
}

async fn login(
    State(state): State<Arc<RwLock<AppState>>>,
    headers: HeaderMap,
    Json(payload): Json<LoginPayload>,
) -> Result<Json<AuthSessionResponse>, (StatusCode, Json<serde_json::Value>)> {
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let username_lower = payload.username.trim().to_lowercase();
    let rate_key = format!(
        "login:{}:{}",
        AuthRateLimiter::extract_client_ip(&headers),
        username_lower
    );
    app.rate_limiter.check_allowed(&rate_key)?;

    if let Some(user) = app
        .personnel_accounts
        .iter()
        .find(|u| u.username.to_lowercase() == username_lower)
    {
        if auth::verify_password_hash(&payload.password, &user.password) {
            if !user.is_active {
                return Err((
                    StatusCode::FORBIDDEN,
                    Json(serde_json::json!({ "error": "This account is currently deactivated. Please contact the administrator." })),
                ));
            }
            app.rate_limiter.clear(&rate_key);
            let token = auth::issue_session_token(&user.id, &user.username);
            return Ok(Json(AuthSessionResponse {
                user: user.clone(),
                token,
            }));
        }
    }

    app.rate_limiter.record_failure(&rate_key);
    Err((
        StatusCode::UNAUTHORIZED,
        Json(serde_json::json!({ "error": "Invalid username or password. Please try again." })),
    ))
}

async fn get_auth_me(auth: AuthenticatedUser) -> Json<AuthMeResponse> {
    Json(to_auth_me(&auth.0))
}

async fn update_own_profile(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<UpdateOwnProfilePayload>,
) -> Result<Json<AuthMeResponse>, (StatusCode, Json<serde_json::Value>)> {
    let (updated, pending_personnel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let Some(pos) = app.personnel_accounts.iter().position(|u| u.id == auth.0.id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "User account not found." })),
            ));
        };
        app.personnel_accounts[pos].contact = payload.contact.trim().to_string();
        let updated = to_auth_me(&app.personnel_accounts[pos]);
        let pending = prepare_personnel_persist(&app);
        (updated, pending)
    };
    persist_pending(pending_personnel).await?;
    Ok(Json(updated))
}

async fn change_password(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    headers: HeaderMap,
    Json(payload): Json<ChangePasswordPayload>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let pending_personnel = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let rate_key = format!(
            "change_pw:{}:{}",
            AuthRateLimiter::extract_client_ip(&headers),
            auth.0.username.to_lowercase()
        );
        app.rate_limiter.check_allowed(&rate_key)?;

        let Some(pos) = app.personnel_accounts.iter().position(|u| u.id == auth.0.id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "User account not found." })),
            ));
        };

        if !auth::verify_password_hash(&payload.current_password, &app.personnel_accounts[pos].password)
        {
            app.rate_limiter.record_failure(&rate_key);
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Current password does not match." })),
            ));
        }

        let clean_new = auth::validate_password_policy(&payload.new_password)?;
        let hashed = auth::hash_password(&clean_new).map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e })),
            )
        })?;

        app.rate_limiter.clear(&rate_key);
        app.personnel_accounts[pos].password = hashed;
        app.personnel_accounts[pos].has_password = true;
        prepare_personnel_persist(&app)
    };

    persist_pending(pending_personnel).await?;

    Ok(Json(serde_json::json!({
        "success": true,
        "message": "Password changed successfully."
    })))
}

// ==========================================
// Authenticated Read-Only Reference Endpoints
// ==========================================

async fn list_reference_barangays(
    State(state): State<Arc<RwLock<AppState>>>,
    _auth: AuthenticatedUser,
) -> Json<Vec<BarangayItem>> {
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Json(app.barangays_list.clone())
}

async fn list_reference_project_batches(
    State(state): State<Arc<RwLock<AppState>>>,
    _auth: AuthenticatedUser,
) -> Json<Vec<ProjectBatch>> {
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Json(app.project_batches.clone())
}

async fn list_reference_personnel_directory(
    State(state): State<Arc<RwLock<AppState>>>,
    _auth: AuthenticatedUser,
) -> Json<Vec<PersonnelDirectoryEntry>> {
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    let entries = app
        .personnel_accounts
        .iter()
        .map(|u| PersonnelDirectoryEntry {
            id: u.id.clone(),
            name: u.name.clone(),
            username: u.username.clone(),
            personnel_type: u.personnel_type.clone(),
            contact: u.contact.clone(),
            is_admin: u.is_admin,
            is_secretary: u.is_secretary || u.allowed_subtabs.iter().any(|s| s == "general-calendar-secretary"),
            is_active: u.is_active,
        })
        .collect();
    Json(entries)
}

async fn get_reference_allowance_rates(
    State(state): State<Arc<RwLock<AppState>>>,
    _auth: AuthenticatedUser,
) -> Json<AllowanceRateConfig> {
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Json(app.allowance_rate_config.clone())
}

async fn list_personnel(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> Result<Json<Vec<PersonnelAccount>>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Ok(Json(app.personnel_accounts.clone()))
}

async fn create_personnel(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreatePersonnelPayload>,
) -> Result<(StatusCode, Json<PersonnelAccount>), (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let clean_pw = auth::validate_password_policy(&payload.password)?;
    let hashed_pw = auth::hash_password(&clean_pw).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
    })?;

    let (new_personnel, pending_personnel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let username_trimmed = payload.username.trim();
        if username_trimmed.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Username is required." })),
            ));
        }
        let username_lower = username_trimmed.to_lowercase();

        if app
            .personnel_accounts
            .iter()
            .any(|u| u.username.to_lowercase() == username_lower)
        {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": "Username is already taken. Please choose another." })),
            ));
        }

        let mut next_num = app
            .personnel_accounts
            .iter()
            .filter_map(|u| u.id.strip_prefix("PERS-").and_then(|s| s.parse::<usize>().ok()))
            .max()
            .unwrap_or(app.personnel_accounts.len())
            + 1;
        let mut id = format!("PERS-{:03}", next_num);
        while app.personnel_accounts.iter().any(|u| u.id == id) {
            next_num += 1;
            id = format!("PERS-{:03}", next_num);
        }

        let mut subtabs = payload.allowed_subtabs;
        let is_secretary = payload.is_secretary.unwrap_or_else(|| {
            subtabs.iter().any(|s| s == "general-calendar-secretary")
        });
        if is_secretary && !subtabs.iter().any(|s| s == "general-calendar-secretary") {
            subtabs.push("general-calendar-secretary".to_string());
        } else if !is_secretary {
            subtabs.retain(|s| s != "general-calendar-secretary");
        }

        let new_personnel = PersonnelAccount {
            id,
            name: payload.name.trim().to_string(),
            username: username_trimmed.to_string(),
            password: hashed_pw,
            personnel_type: payload.personnel_type,
            contact: payload.contact.unwrap_or_default(),
            allowed_subtabs: subtabs,
            is_admin: payload.is_admin.unwrap_or(false),
            is_secretary,
            is_active: true,
            has_password: true,
            created_at: chrono::Local::now().format("%Y-%m-%d").to_string(),
        };

        app.personnel_accounts.push(new_personnel.clone());
        let pending = prepare_personnel_persist(&app);
        (new_personnel, pending)
    };

    persist_pending(pending_personnel).await?;
    Ok((StatusCode::CREATED, Json(new_personnel)))
}

async fn update_personnel(
    Path(id): Path<String>,
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<UpdatePersonnelPayload>,
) -> Result<Json<PersonnelAccount>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;

    let hashed_new_pw = if let Some(ref password) = payload.password {
        if !password.trim().is_empty() {
            let clean = auth::validate_password_policy(password)?;
            Some(auth::hash_password(&clean).map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(serde_json::json!({ "error": e })),
                )
            })?)
        } else {
            None
        }
    } else {
        None
    };

    let (updated, pending_personnel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let Some(pos) = app.personnel_accounts.iter().position(|u| u.id == id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Personnel account not found." })),
            ));
        };

        if let Some(name) = payload.name {
            app.personnel_accounts[pos].name = name;
        }
        if let Some(pt) = payload.personnel_type {
            app.personnel_accounts[pos].personnel_type = pt;
        }
        if let Some(contact) = payload.contact {
            app.personnel_accounts[pos].contact = contact;
        }
        if let Some(subtabs) = payload.allowed_subtabs {
            app.personnel_accounts[pos].is_secretary = payload
                .is_secretary
                .unwrap_or_else(|| subtabs.iter().any(|s| s == "general-calendar-secretary"));
            app.personnel_accounts[pos].allowed_subtabs = subtabs;
        } else if let Some(is_sec) = payload.is_secretary {
            app.personnel_accounts[pos].is_secretary = is_sec;
            if is_sec
                && !app.personnel_accounts[pos]
                    .allowed_subtabs
                    .iter()
                    .any(|s| s == "general-calendar-secretary")
            {
                app.personnel_accounts[pos]
                    .allowed_subtabs
                    .push("general-calendar-secretary".to_string());
            } else if !is_sec {
                app.personnel_accounts[pos]
                    .allowed_subtabs
                    .retain(|s| s != "general-calendar-secretary");
            }
        }
        if let Some(is_admin) = payload.is_admin {
            app.personnel_accounts[pos].is_admin = is_admin;
        }
        if let Some(is_active) = payload.is_active {
            app.personnel_accounts[pos].is_active = is_active;
        }
        if let Some(hashed) = hashed_new_pw {
            app.personnel_accounts[pos].password = hashed;
            app.personnel_accounts[pos].has_password = true;
        }
        let updated = app.personnel_accounts[pos].clone();
        let pending = prepare_personnel_persist(&app);
        (updated, pending)
    };

    persist_pending(pending_personnel).await?;
    Ok(Json(updated))
}

async fn delete_personnel(
    Path(id): Path<String>,
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    headers: HeaderMap,
    body: Bytes,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    let actor = auth.require_admin()?;
    let pending_personnel = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        verify_admin_delete_password(&app, actor, &headers, &body)?;

        let Some(pos) = app.personnel_accounts.iter().position(|u| u.id == id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Personnel account not found." })),
            ));
        };

        if app.personnel_accounts[pos].username == "admin" {
            return Err((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({ "error": "Primary administrator account cannot be deleted." })),
            ));
        }
        if app.personnel_accounts[pos].id == actor.id {
            return Err((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({ "error": "You cannot delete your own active administrator account." })),
            ));
        }
        app.personnel_accounts.remove(pos);
        prepare_personnel_persist(&app)
    };

    persist_pending(pending_personnel).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn admin_reset_password(
    Path(id): Path<String>,
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<AdminResetPasswordPayload>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let clean_pw = auth::validate_password_policy(&payload.new_password)?;
    let hashed_pw = auth::hash_password(&clean_pw).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
    })?;

    let (name, username, pending_personnel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let Some(pos) = app.personnel_accounts.iter().position(|u| u.id == id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Personnel account not found." })),
            ));
        };

        app.personnel_accounts[pos].password = hashed_pw;
        app.personnel_accounts[pos].has_password = true;
        let name = app.personnel_accounts[pos].name.clone();
        let username = app.personnel_accounts[pos].username.clone();
        let pending = prepare_personnel_persist(&app);
        (name, username, pending)
    };

    persist_pending(pending_personnel).await?;
    Ok(Json(serde_json::json!({
        "success": true,
        "message": format!("Password for {} ({}) has been reset.", name, username)
    })))
}

async fn list_personnel_types(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> Result<Json<Vec<PersonnelType>>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Ok(Json(app.personnel_types.clone()))
}

#[derive(Deserialize)]
struct DeleteTypeQuery {
    name: Option<String>,
}

async fn create_personnel_type(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreatePersonnelTypePayload>,
) -> Result<(StatusCode, Json<PersonnelType>), (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let (new_type, pending_types) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let name_trimmed = payload.name.trim();

        if name_trimmed.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Type name cannot be empty." })),
            ));
        }

        if app
            .personnel_types
            .iter()
            .any(|pt| pt.name.eq_ignore_ascii_case(name_trimmed))
        {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": "Personnel type already exists." })),
            ));
        }

        let mut next_num = app
            .personnel_types
            .iter()
            .filter_map(|pt| pt.id.strip_prefix("PT-").and_then(|s| s.parse::<u32>().ok()))
            .max()
            .unwrap_or(0)
            + 1;
        let mut id = format!("PT-{:02}", next_num);
        while app.personnel_types.iter().any(|pt| pt.id == id) {
            next_num += 1;
            id = format!("PT-{:02}", next_num);
        }

        let new_type = PersonnelType {
            id,
            name: name_trimmed.to_string(),
            category: payload.category.unwrap_or_else(|| "Custom".to_string()),
            is_system_default: false,
        };

        app.personnel_types.push(new_type.clone());
        let pending = prepare_personnel_types_persist(&app);
        (new_type, pending)
    };

    persist_pending(pending_types).await?;
    Ok((StatusCode::CREATED, Json(new_type)))
}

#[derive(Deserialize)]
struct UpdatePersonnelTypePayload {
    name: String,
}

async fn update_personnel_type(
    Path(id): Path<String>,
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<UpdatePersonnelTypePayload>,
) -> Result<Json<PersonnelType>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let (updated, pending_types, pending_personnel) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let new_name_trimmed = payload.name.trim();

        if new_name_trimmed.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Category name cannot be empty." })),
            ));
        }

        let pos = match app
            .personnel_types
            .iter()
            .position(|pt| pt.id == id || pt.name.eq_ignore_ascii_case(&id))
        {
            Some(p) => p,
            None => {
                return Err((
                    StatusCode::NOT_FOUND,
                    Json(serde_json::json!({ "error": "Personnel category not found." })),
                ));
            }
        };

        let target_id = app.personnel_types[pos].id.clone();
        if app
            .personnel_types
            .iter()
            .any(|pt| pt.id != target_id && pt.name.eq_ignore_ascii_case(new_name_trimmed))
        {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": "A personnel category with this name already exists." })),
            ));
        }

        let old_name = app.personnel_types[pos].name.clone();
        app.personnel_types[pos].name = new_name_trimmed.to_string();
        let updated = app.personnel_types[pos].clone();
        let pending_types = prepare_personnel_types_persist(&app);

        // Cascading update: also update any personnel accounts with the old category name
        let mut updated_accounts = false;
        for user in app.personnel_accounts.iter_mut() {
            if user.personnel_type == old_name {
                user.personnel_type = new_name_trimmed.to_string();
                updated_accounts = true;
            }
        }
        let pending_personnel = if updated_accounts {
            prepare_personnel_persist(&app)
        } else {
            None
        };

        (updated, pending_types, pending_personnel)
    };

    persist_pending(pending_types).await?;
    persist_pending(pending_personnel).await?;
    Ok(Json(updated))
}

async fn delete_personnel_type(
    Path(id): Path<String>,
    Query(params): Query<DeleteTypeQuery>,
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let pending_types = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());

        let target_pos = if let Some(target_name) = &params.name {
            app.personnel_types
                .iter()
                .position(|pt| pt.name.eq_ignore_ascii_case(target_name))
        } else {
            app.personnel_types
                .iter()
                .position(|pt| (pt.id == id || pt.name.eq_ignore_ascii_case(&id)) && !pt.is_system_default)
                .or_else(|| {
                    app.personnel_types
                        .iter()
                        .position(|pt| pt.id == id || pt.name.eq_ignore_ascii_case(&id))
                })
        };

        let pos = match target_pos {
            Some(p) => p,
            None => {
                return Err((
                    StatusCode::NOT_FOUND,
                    Json(serde_json::json!({ "error": "Personnel category not found." })),
                ));
            }
        };

        let pt = &app.personnel_types[pos];
        let type_name = pt.name.clone();
        let assigned_count = app
            .personnel_accounts
            .iter()
            .filter(|u| u.personnel_type == type_name)
            .count();

        if assigned_count > 0 {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({
                    "error": format!(
                        "Cannot delete '{}' because {} active personnel account(s) are currently assigned to it. Please reassign them first.",
                        type_name, assigned_count
                    )
                })),
            ));
        }

        app.personnel_types.remove(pos);
        prepare_personnel_types_persist(&app)
    };

    persist_pending(pending_types).await?;
    Ok(StatusCode::NO_CONTENT)
}

// ==========================================
// Project Batches Handlers
// ==========================================

async fn list_project_batches(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> Result<Json<Vec<ProjectBatch>>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Ok(Json(app.project_batches.clone()))
}

async fn create_project_batch(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreateProjectBatchPayload>,
) -> Result<(StatusCode, Json<ProjectBatch>), (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let (new_batch, pending_batches) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let name_trimmed = payload.name.trim();

        if name_trimmed.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Batch name cannot be empty" })),
            ));
        }

        if app
            .project_batches
            .iter()
            .any(|b| b.name.eq_ignore_ascii_case(name_trimmed))
        {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": format!("Project Batch '{}' already exists", name_trimmed) })),
            ));
        }

        let mut next_num = app.project_batches.len() + 1;
        let mut id = format!("PB-{:03}", next_num);
        while app.project_batches.iter().any(|b| b.id == id) {
            next_num += 1;
            id = format!("PB-{:03}", next_num);
        }
        let new_batch = ProjectBatch {
            id,
            name: name_trimmed.to_string(),
            description: payload.description,
        };

        app.project_batches.push(new_batch.clone());
        let pending = prepare_project_batches_persist(&app);
        (new_batch, pending)
    };

    persist_pending(pending_batches).await?;
    Ok((StatusCode::CREATED, Json(new_batch)))
}

async fn update_project_batch(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateProjectBatchPayload>,
) -> Result<Json<ProjectBatch>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let (updated, pending_batches, pending_memos, pending_projects, pending_travels) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let name_trimmed = payload.name.trim();

        if name_trimmed.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Batch name cannot be empty" })),
            ));
        }

        if app
            .project_batches
            .iter()
            .any(|b| b.id != id && b.name.eq_ignore_ascii_case(name_trimmed))
        {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": format!("Batch name '{}' already exists", name_trimmed) })),
            ));
        }

        let Some(pos) = app.project_batches.iter().position(|b| b.id == id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Project batch not found" })),
            ));
        };

        let old_name = app.project_batches[pos].name.clone();
        app.project_batches[pos].name = name_trimmed.to_string();
        if payload.description.is_some() {
            app.project_batches[pos].description = payload.description;
        }
        let updated = app.project_batches[pos].clone();
        let pending_batches = prepare_project_batches_persist(&app);

        // Cascading update: update active service memos referencing this batch
        let mut memos_changed = false;
        for memo in app.service_memos.iter_mut() {
            if memo.project_batch == old_name {
                memo.project_batch = name_trimmed.to_string();
                memos_changed = true;
            }
        }
        let pending_memos = if memos_changed {
            prepare_service_memos_persist(&app)
        } else {
            None
        };

        // Cascading update: update projects referencing this batch
        let mut projects_changed = false;
        for prj in app.projects.iter_mut() {
            if prj.batch == old_name {
                prj.batch = name_trimmed.to_string();
                projects_changed = true;
            }
        }
        let pending_projects = if projects_changed {
            prepare_projects_persist(&app)
        } else {
            None
        };

        // Cascading update: update field travel schedules & itinerary items referencing this batch
        let rename_batch_field = |raw: &str| -> String {
            raw.split(',')
                .map(|part| {
                    let trimmed = part.trim();
                    if trimmed == old_name {
                        name_trimmed.to_string()
                    } else {
                        trimmed.to_string()
                    }
                })
                .filter(|s| !s.is_empty())
                .collect::<Vec<String>>()
                .join(", ")
        };
        let mut travels_changed = false;
        for sched in app.travel_schedules.iter_mut() {
            let updated_default = rename_batch_field(&sched.default_project_batch);
            if updated_default != sched.default_project_batch {
                sched.default_project_batch = updated_default;
                travels_changed = true;
            }
            for item in sched.itinerary_items.iter_mut() {
                let updated_item_batch = rename_batch_field(&item.project_batch);
                if updated_item_batch != item.project_batch {
                    item.project_batch = updated_item_batch;
                    travels_changed = true;
                }
            }
        }
        let pending_travels = if travels_changed {
            prepare_field_travel_persist(&app)
        } else {
            None
        };

        (
            updated,
            pending_batches,
            pending_memos,
            pending_projects,
            pending_travels,
        )
    };

    persist_pending(pending_batches).await?;
    persist_pending(pending_memos).await?;
    persist_pending(pending_projects).await?;
    persist_pending(pending_travels).await?;
    Ok(Json(updated))
}

async fn delete_project_batch(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let pending_batches = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let Some(pos) = app.project_batches.iter().position(|b| b.id == id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Project batch not found" })),
            ));
        };
        let batch_name = app.project_batches[pos].name.clone();

        // Safeguard: block deletion if any active memo or project references this batch
        let memo_count = app
            .service_memos
            .iter()
            .filter(|m| m.project_batch == batch_name)
            .count();
        let project_count = app
            .projects
            .iter()
            .filter(|p| p.batch == batch_name)
            .count();

        if memo_count > 0 || project_count > 0 {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": format!(
                        "Cannot delete '{}': currently referenced by {} service memo(s) and {} project(s). Reassign them first.",
                        batch_name, memo_count, project_count
                    )
                })),
            ));
        }

        app.project_batches.remove(pos);
        prepare_project_batches_persist(&app)
    };

    persist_pending(pending_batches).await?;
    Ok(StatusCode::NO_CONTENT)
}

// ==========================================
// Barangays Handlers
// ==========================================

async fn list_barangays(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
) -> Result<Json<Vec<BarangayItem>>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let app = state.read().unwrap_or_else(|e| e.into_inner());
    Ok(Json(app.barangays_list.clone()))
}

async fn create_barangay(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Json(payload): Json<CreateBarangayPayload>,
) -> Result<(StatusCode, Json<BarangayItem>), (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let (new_bgy, pending_barangays) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let name_trimmed = payload.name.trim();

        if name_trimmed.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Barangay name cannot be empty" })),
            ));
        }

        if app
            .barangays_list
            .iter()
            .any(|b| b.name.eq_ignore_ascii_case(name_trimmed))
        {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": format!("Barangay / Site '{}' already exists", name_trimmed) })),
            ));
        }

        let mut next_num = app.barangays_list.len() + 1;
        let mut id = format!("BGY-{:03}", next_num);
        while app.barangays_list.iter().any(|b| b.id == id) {
            next_num += 1;
            id = format!("BGY-{:03}", next_num);
        }
        let new_bgy = BarangayItem {
            id,
            name: name_trimmed.to_string(),
            municipality: payload.municipality,
        };

        app.barangays_list.push(new_bgy.clone());
        let pending = prepare_barangays_persist(&app);
        (new_bgy, pending)
    };

    persist_pending(pending_barangays).await?;
    Ok((StatusCode::CREATED, Json(new_bgy)))
}

async fn update_barangay(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
    Json(payload): Json<UpdateBarangayPayload>,
) -> Result<Json<BarangayItem>, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let (updated, pending_barangays, pending_memos, pending_visits, pending_travels) = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let name_trimmed = payload.name.trim();

        if name_trimmed.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Barangay name cannot be empty" })),
            ));
        }

        if app
            .barangays_list
            .iter()
            .any(|b| b.id != id && b.name.eq_ignore_ascii_case(name_trimmed))
        {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": format!("Barangay / Site '{}' already exists", name_trimmed) })),
            ));
        }

        let Some(pos) = app.barangays_list.iter().position(|b| b.id == id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Barangay not found" })),
            ));
        };

        let old_name = app.barangays_list[pos].name.clone();
        let updated_municipality = payload.municipality.clone();
        app.barangays_list[pos].name = name_trimmed.to_string();
        if payload.municipality.is_some() {
            app.barangays_list[pos].municipality = payload.municipality;
        }
        let updated = app.barangays_list[pos].clone();
        let pending_barangays = prepare_barangays_persist(&app);

        // Cascading update: update service memos, barangay visits, and travel schedules covering this barangay
        let mut memos_changed = false;
        for memo in app.service_memos.iter_mut() {
            for bgy in memo.barangays.iter_mut() {
                if *bgy == old_name {
                    *bgy = name_trimmed.to_string();
                    memos_changed = true;
                }
            }
        }
        let pending_memos = if memos_changed {
            prepare_service_memos_persist(&app)
        } else {
            None
        };

        let mut visits_changed = false;
        for visit in app.barangay_visits.iter_mut() {
            if visit.barangay == old_name {
                visit.barangay = name_trimmed.to_string();
                if let Some(ref muni) = updated_municipality {
                    visit.municipality = muni.clone();
                }
                visits_changed = true;
            }
        }
        let pending_visits = if visits_changed {
            prepare_barangay_visits_persist(&app)
        } else {
            None
        };

        let mut travels_changed = false;
        for sched in app.travel_schedules.iter_mut() {
            for item in sched.itinerary_items.iter_mut() {
                if item.barangay == old_name {
                    item.barangay = name_trimmed.to_string();
                    travels_changed = true;
                }
            }
        }
        let pending_travels = if travels_changed {
            prepare_field_travel_persist(&app)
        } else {
            None
        };

        (
            updated,
            pending_barangays,
            pending_memos,
            pending_visits,
            pending_travels,
        )
    };

    persist_pending(pending_barangays).await?;
    persist_pending(pending_memos).await?;
    persist_pending(pending_visits).await?;
    persist_pending(pending_travels).await?;
    Ok(Json(updated))
}

async fn delete_barangay(
    State(state): State<Arc<RwLock<AppState>>>,
    auth: AuthenticatedUser,
    Path(id): Path<String>,
) -> Result<StatusCode, (StatusCode, Json<serde_json::Value>)> {
    auth.require_admin()?;
    let pending_barangays = {
        let mut app = state.write().unwrap_or_else(|e| e.into_inner());
        let Some(pos) = app.barangays_list.iter().position(|b| b.id == id) else {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "Barangay not found" })),
            ));
        };
        let bgy_name = app.barangays_list[pos].name.clone();

        // Safeguard: block deletion if any active memo or visit log covers this barangay
        let memo_count = app
            .service_memos
            .iter()
            .filter(|m| m.barangays.contains(&bgy_name))
            .count();
        let visit_count = app
            .barangay_visits
            .iter()
            .filter(|v| v.barangay == bgy_name)
            .count();

        if memo_count > 0 || visit_count > 0 {
            let mut refs = Vec::new();
            if memo_count > 0 {
                refs.push(format!("{} active service memo(s)", memo_count));
            }
            if visit_count > 0 {
                refs.push(format!("{} barangay visit log(s)", visit_count));
            }
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({
                    "error": format!(
                        "Cannot delete '{}': currently referenced by {}. Remove or reassign those records first.",
                        bgy_name,
                        refs.join(" and ")
                    )
                })),
            ));
        }

        app.barangays_list.remove(pos);
        prepare_barangays_persist(&app)
    };

    persist_pending(pending_barangays).await?;
    Ok(StatusCode::NO_CONTENT)
}

// ==========================================
// Application Router & Store Initialization
// ==========================================

const DEFAULT_CORS_ORIGINS: &str =
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,https://dasureco-sbu.pages.dev";
const STANDARD_BODY_LIMIT_BYTES: usize = 2 * 1024 * 1024;
const UPLOAD_BODY_LIMIT_BYTES: usize = 15 * 1024 * 1024;
const PDF_UPLOAD_BODY_LIMIT_BYTES: usize = 25 * 1024 * 1024;

fn load_all_stores(initial_state: &mut AppState, data_dir: &std::path::Path) -> Result<(), String> {
    let personnel_store_path = data_dir.join("personnel_store.json");
    load_personnel_store(initial_state, &personnel_store_path)?;

    let store_path = data_dir.join("field_travel_store.json");
    load_field_travel_store(initial_state, &store_path);

    let monthly_reports_store_path = data_dir.join("monthly_reports_store.json");
    load_monthly_reports_store(initial_state, &monthly_reports_store_path);

    let load_collections_store_path = data_dir.join("load_collections_store.json");
    load_load_collections_store(initial_state, &load_collections_store_path);

    let deliverables_store_path = data_dir.join("deliverables.json");
    load_deliverables_store(initial_state, &deliverables_store_path);

    let assigned_tasks_store_path = data_dir.join("assigned_tasks.json");
    load_assigned_tasks_store(initial_state, &assigned_tasks_store_path);

    let service_memos_store_path = data_dir.join("service_memos_store.json");
    load_service_memos_store(initial_state, &service_memos_store_path);

    let account_status_store_path = data_dir.join("account_status_store.json");
    load_account_status_store(initial_state, &account_status_store_path);

    let personnel_types_store_path = data_dir.join("personnel_types_store.json");
    load_vec_store(
        &mut initial_state.personnel_types,
        &mut initial_state.personnel_types_store_path,
        &personnel_types_store_path,
        "personnel_types",
    );

    let project_batches_store_path = data_dir.join("project_batches_store.json");
    load_vec_store(
        &mut initial_state.project_batches,
        &mut initial_state.project_batches_store_path,
        &project_batches_store_path,
        "project_batches",
    );

    let barangays_store_path = data_dir.join("barangays_store.json");
    load_vec_store(
        &mut initial_state.barangays_list,
        &mut initial_state.barangays_store_path,
        &barangays_store_path,
        "barangays",
    );

    let unit_movements_store_path = data_dir.join("unit_movements_store.json");
    load_vec_store(
        &mut initial_state.unit_movements,
        &mut initial_state.unit_movements_store_path,
        &unit_movements_store_path,
        "unit_movements",
    );

    let barangay_visits_store_path = data_dir.join("barangay_visits_store.json");
    load_vec_store(
        &mut initial_state.barangay_visits,
        &mut initial_state.barangay_visits_store_path,
        &barangay_visits_store_path,
        "barangay_visits",
    );

    let projects_store_path = data_dir.join("projects_store.json");
    load_vec_store(
        &mut initial_state.projects,
        &mut initial_state.projects_store_path,
        &projects_store_path,
        "projects",
    );

    let mco_accounts_store_path = data_dir.join("mco_accounts_store.json");
    load_vec_store(
        &mut initial_state.mco_accounts,
        &mut initial_state.mco_accounts_store_path,
        &mco_accounts_store_path,
        "mco_accounts",
    );

    let institutional_pdfs_store_path = data_dir.join("institutional_pdfs_store.json");
    load_vec_store(
        &mut initial_state.institutional_pdfs,
        &mut initial_state.institutional_pdfs_store_path,
        &institutional_pdfs_store_path,
        "institutional_pdfs",
    );
    Ok(())
}

fn build_cors_layer_from_origins(raw_origins: &str) -> CorsLayer {
    let effective = if raw_origins.trim().is_empty() {
        DEFAULT_CORS_ORIGINS
    } else {
        raw_origins
    };
    let origins: Vec<HeaderValue> = effective
        .split(',')
        .map(|o| o.trim().trim_end_matches('/'))
        .filter(|o| !o.is_empty())
        .filter_map(|o| HeaderValue::from_str(o).ok())
        .collect();

    CorsLayer::new()
        .allow_origin(origins)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            CONTENT_TYPE,
            AUTHORIZATION,
            HeaderName::from_static("x-admin-password"),
        ])
        .expose_headers([CONTENT_DISPOSITION])
}

fn build_cors_layer() -> CorsLayer {
    let raw = std::env::var("SBU_CORS_ORIGINS").unwrap_or_default();
    build_cors_layer_from_origins(&raw)
}

async fn security_headers_middleware(req: Request, next: Next) -> Response {
    let path = req.uri().path();
    let is_api_route = path == "/api" || path.starts_with("/api/");
    let mut resp = next.run(req).await;
    let headers = resp.headers_mut();
    headers.insert(
        X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        REFERRER_POLICY,
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    if is_api_route {
        headers.insert(CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    resp
}

pub fn build_app_router_with_cors(state: Arc<RwLock<AppState>>, cors: CorsLayer) -> Router {
    let standard_routes = Router::new()
        .route("/api/health", get(health_check))
        .route("/api/dashboard/stats", get(get_executive_summary))
        // Technical
        .route("/api/technical/summary", get(get_technical_summary))
        .route("/api/unit-inspections", get(list_unit_inspections))
        .route("/api/technical/memos", get(list_service_memos).post(create_service_memo))
        .route("/api/technical/memos/{id}", put(update_service_memo).delete(delete_service_memo))
        .route("/api/technical/memos/{id}/status", patch(update_service_memo_status))
        .route("/api/technical/movements", get(list_unit_movements).post(create_unit_movement))
        .route("/api/technical/movements/{id}", put(update_unit_movement).delete(delete_unit_movement))
        .route("/api/technical/movements/{id}/status", patch(update_unit_movement_status))
        .route("/api/technical/travels", get(list_travel_schedules).post(create_travel_schedule))
        .route("/api/technical/travels/lookup", get(lookup_travel_schedule_for_allowance))
        .route("/api/technical/travels/{id}", put(update_travel_schedule).delete(delete_travel_schedule))
        .route("/api/technical/travels/{id}/amend", post(amend_travel_schedule))
        .route("/api/technical/travels/{id}/cancel", post(cancel_travel_schedule))
        .route(
            "/api/technical/travels/{id}/create-allowance-request",
            post(create_allowance_request_from_travel),
        )
        .route("/api/technical/barangay-visits", get(list_barangay_visits).post(create_barangay_visit))
        .route("/api/technical/barangay-visits/{id}", put(update_barangay_visit).delete(delete_barangay_visit))
        .route("/api/technical/accounts", get(list_mco_accounts))
        .route("/api/technical/accounts/{id}/tag", patch(toggle_mco_account_tag))
        // Account Status Tagging (vw_account_status)
        .route("/api/account-status", get(get_account_status))
        .route("/api/account-status/{period}", delete(delete_account_status_snapshot))
        .route("/api/account-status/{period}/{user_code}", patch(update_account_status))
        // Financial
        .route(
            "/api/financial/load-collections",
            get(list_load_collections).post(create_load_collection),
        )
        .route(
            "/api/financial/load-collections/{id}",
            put(update_load_collection).delete(delete_load_collection),
        )
        .route("/api/monthly-reports", get(list_monthly_reports).post(save_monthly_report))
        .route("/api/monthly-reports/{id}", delete(delete_monthly_report))
        // Institutional
        .route(
            "/api/institutional/{category}/documents",
            get(list_institutional_pdf_documents),
        )
        .route(
            "/api/institutional/{category}/documents/{id}",
            delete(delete_institutional_pdf_document),
        )
        .route(
            "/api/institutional/{category}/documents/{id}/file",
            get(serve_institutional_pdf_file),
        )
        // Requests & Approvals (Module B)
        .route("/api/requests/travel-allowances", get(list_travel_requests).post(create_travel_request))
        .route("/api/requests/travel-allowances/{id}", get(get_travel_request).put(update_travel_request).delete(delete_travel_request))
        .route("/api/requests/travel-allowances/{id}/decision", post(decide_travel_request))
        .route("/api/requests/travel-allowances/{id}/cancel", post(cancel_travel_request))
        // Admin Allowance Rate Configuration
        .route("/api/admin/allowance-rates", get(get_allowance_rates).put(update_allowance_rates))
        // General
        .route("/api/general/projects", get(list_projects).post(create_project))
        .route("/api/general/deliverables", get(list_deliverables).post(create_deliverable))
        .route("/api/general/deliverables/{id}", put(update_deliverable).delete(delete_deliverable))
        .route("/api/general/deliverables/{id}/status", patch(update_deliverable_status))
        .route("/api/general/tasks", get(list_assigned_tasks).post(create_assigned_task))
        .route("/api/general/tasks/mine", get(list_my_assigned_tasks))
        .route("/api/general/tasks/{id}", put(update_assigned_task).delete(delete_assigned_task))
        .route("/api/general/tasks/{id}/status", patch(update_assigned_task_status))
        // Authentication
        .route("/api/auth/login", post(login))
        .route("/api/auth/me", get(get_auth_me).patch(update_own_profile))
        .route("/api/auth/change-password", post(change_password))
        // Authenticated Reference Dropdowns
        .route("/api/reference/barangays", get(list_reference_barangays))
        .route("/api/reference/project-batches", get(list_reference_project_batches))
        .route("/api/reference/personnel", get(list_reference_personnel_directory))
        .route("/api/reference/allowance-rates", get(get_reference_allowance_rates))
        // Admin Personnel Management
        .route("/api/admin/personnel", get(list_personnel).post(create_personnel))
        .route("/api/admin/personnel/{id}", put(update_personnel).delete(delete_personnel))
        .route("/api/admin/personnel/{id}/reset-password", post(admin_reset_password))
        // Admin Personnel Types
        .route("/api/admin/personnel-types", get(list_personnel_types).post(create_personnel_type))
        .route("/api/admin/personnel-types/{id}", put(update_personnel_type).delete(delete_personnel_type))
        // Admin Project Batches
        .route("/api/admin/project-batches", get(list_project_batches).post(create_project_batch))
        .route("/api/admin/project-batches/{id}", put(update_project_batch).delete(delete_project_batch))
        // Admin Barangays & Sites
        .route("/api/admin/barangays", get(list_barangays).post(create_barangay))
        .route("/api/admin/barangays/{id}", put(update_barangay).delete(delete_barangay))
        .layer(DefaultBodyLimit::max(STANDARD_BODY_LIMIT_BYTES));

    let upload_routes = Router::new()
        .route("/api/account-status/parse", post(parse_account_status_excel))
        .route("/api/account-status/import", post(import_account_status))
        .route("/api/account-status/export", post(export_account_status_excel))
        .route("/api/monthly-reports/extract", post(extract_monthly_report))
        .route("/api/technical/memos/{id}/attend", patch(attend_service_memo))
        .layer(DefaultBodyLimit::max(UPLOAD_BODY_LIMIT_BYTES));

    let pdf_upload_routes = Router::new()
        .route(
            "/api/institutional/{category}/documents",
            post(upload_institutional_pdf_document),
        )
        .layer(DefaultBodyLimit::max(PDF_UPLOAD_BODY_LIMIT_BYTES));

    standard_routes
        .merge(upload_routes)
        .merge(pdf_upload_routes)
        .layer(cors)
        .layer(middleware::from_fn(security_headers_middleware))
        .with_state(state)
}

pub fn build_app_router(state: Arc<RwLock<AppState>>) -> Router {
    build_app_router_with_cors(state, build_cors_layer())
}

#[tokio::main]
async fn main() -> Result<(), String> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if !args.is_empty() { return provisioning::run(&args).await; }
    auth::initialize_signing_secret()?;
    let db_path = if cfg!(debug_assertions) { db::resolve_db_path() } else {
        PathBuf::from(std::env::var("SBU_DB_PATH").map_err(|_| "Set an explicit absolute SBU_DB_PATH in production.")?)
    };
    let db_path = provisioning::selected_path(&db_path, true)?;
    // Claim the fixed port before touching SQLite, including when an older backend is running.
    let listener = tokio::net::TcpListener::bind(SocketAddr::from(([127, 0, 0, 1], 8080)))
        .await.map_err(|_| "Backend port is already in use; database was not opened.")?;
    let _database_lock = provisioning::lock_database(&db_path)?;
    let pool = db::open_sqlite_pool(&db_path).await?;
    if !cfg!(debug_assertions) && db::is_development_database(&pool).await? {
        return Err("Development test-account databases cannot be served by release builds.".into());
    }
    let mut initial_state = runtime_state();
    if !db::is_initialized(&pool).await? {
        load_all_stores(&mut initial_state, &resolve_data_dir())?;
        if initial_state.personnel_accounts.is_empty() {
            return Err("No personnel found. Stop serving and use --provision-admin --db ABSOLUTE_PATH, or explicitly import legacy data.".into());
        }
    }
    db::initialize_or_hydrate_state(&pool, &mut initial_state).await?;
    if initial_state.personnel_accounts.is_empty() {
        return Err("No personnel found. Use explicit administrator provisioning before serving.".into());
    }
    clear_json_store_paths(&mut initial_state);
    initial_state.institutional_pdf_storage_dir = Some(storage::resolve_pdf_archives_dir());
    let state = Arc::new(RwLock::new(initial_state));
    println!("DASURECO SBU backend ready on http://127.0.0.1:8080");
    axum::serve(listener, build_app_router(state)).await.map_err(|_| "Backend server failed.".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::extract::FromRequestParts;
    use axum::http::{HeaderValue, Request};

    fn auth_for(state: &Arc<RwLock<AppState>>, username: &str) -> AuthenticatedUser {
        let app = state.read().unwrap();
        let acc = app
            .personnel_accounts
            .iter()
            .find(|u| u.username.eq_ignore_ascii_case(username))
            .unwrap_or_else(|| panic!("Test account '{}' not found", username))
            .clone();
        AuthenticatedUser(acc)
    }

    fn admin_pw_headers(pw: &str) -> HeaderMap {
        let mut h = HeaderMap::new();
        h.insert("x-admin-password", HeaderValue::from_str(pw).unwrap());
        h
    }

    async fn json_body<T: serde::de::DeserializeOwned>(resp: axum::response::Response) -> T {
        let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
            .await
            .unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    #[tokio::test]
    async fn personnel_delete_requires_current_admin_password_and_preserves_protected_accounts() {
        let pool = db::open_sqlite_in_memory().await.unwrap();
        let mut initial = seed_data();
        let primary = initial
            .personnel_accounts
            .iter()
            .find(|user| user.username == "admin")
            .unwrap()
            .clone();
        let target = initial
            .personnel_accounts
            .iter()
            .find(|user| !user.is_admin)
            .unwrap()
            .clone();
        let mut admin = primary.clone();
        admin.id = "PERS-DELETE-TEST-ADMIN".into();
        admin.username = "personnel-delete-test-admin".into();
        let password = "Test-only-pāssword";
        admin.password = auth::hash_password(password).unwrap();
        initial.personnel_accounts.push(admin.clone());
        db::initialize_or_hydrate_state(&pool, &mut initial)
            .await
            .unwrap();
        let state = Arc::new(RwLock::new(initial));
        let router = build_app_router(state.clone());
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let server = tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
        let admin_bearer = format!(
            "Bearer {}",
            auth::issue_session_token(&admin.id, &admin.username)
        );
        let staff_bearer = format!(
            "Bearer {}",
            auth::issue_session_token(&target.id, &target.username)
        );

        let rejected = [
            (None, &target.id, Some(password), 401, "UNAUTHORIZED"),
            (
                Some(&staff_bearer),
                &target.id,
                Some(password),
                403,
                "FORBIDDEN",
            ),
            (
                Some(&admin_bearer),
                &target.id,
                None,
                401,
                "Admin authorization password is required",
            ),
            (
                Some(&admin_bearer),
                &target.id,
                Some(""),
                401,
                "Admin authorization password is required",
            ),
            (
                Some(&admin_bearer),
                &target.id,
                Some("incorrect"),
                401,
                "Invalid admin authorization password",
            ),
            (
                Some(&admin_bearer),
                &primary.id,
                Some(password),
                403,
                "Primary administrator account cannot be deleted.",
            ),
            (
                Some(&admin_bearer),
                &admin.id,
                Some(password),
                403,
                "You cannot delete your own active administrator account.",
            ),
        ];
        for (bearer, id, supplied, expected_status, expected_error) in rejected {
            let mut headers = vec![("Content-Type", "application/json")];
            if let Some(bearer) = bearer {
                headers.push(("Authorization", bearer));
            }
            let payload = supplied.map_or_else(Vec::new, |value| {
                serde_json::to_vec(&serde_json::json!({ "password": value })).unwrap()
            });
            let (status, _, body) = send_http_request_to_addr(
                addr,
                "DELETE",
                &format!("/api/admin/personnel/{id}"),
                &headers,
                payload,
            )
            .await;
            assert_eq!(status, expected_status, "Expected error: {expected_error}");
            let error: serde_json::Value = serde_json::from_slice(&body).unwrap();
            assert_eq!(error["error"], expected_error);
            assert!(
                state
                    .read()
                    .unwrap()
                    .personnel_accounts
                    .iter()
                    .any(|user| user.id == *id)
            );
            let exists: bool =
                sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM personnel_accounts WHERE id = ?)")
                    .bind(id)
                    .fetch_one(&pool)
                    .await
                    .unwrap();
            assert!(exists);
        }

        let (status, _, body) = send_http_request_to_addr(
            addr,
            "DELETE",
            &format!("/api/admin/personnel/{}", target.id),
            &[
                ("Authorization", &admin_bearer),
                ("Content-Type", "application/json"),
            ],
            serde_json::to_vec(&serde_json::json!({ "password": password })).unwrap(),
        )
        .await;
        assert_eq!(status, 204);
        assert!(body.is_empty());
        assert!(
            !state
                .read()
                .unwrap()
                .personnel_accounts
                .iter()
                .any(|user| user.id == target.id)
        );
        let exists: bool =
            sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM personnel_accounts WHERE id = ?)")
                .bind(&target.id)
                .fetch_one(&pool)
                .await
                .unwrap();
        assert!(!exists);
        server.abort();
    }

    #[test]
    fn barangay_visits_seed_starts_empty_and_resolves_admin_barangays() {
        let app = seed_data();
        assert!(app.barangay_visits.is_empty());
        assert!(!app.barangays_list.is_empty());

        let resolved = resolve_admin_barangay(&app, "asbang, matanao").expect("Should match Admin Barangay");
        assert_eq!(resolved.0, "Asbang, Matanao");
        assert_eq!(resolved.1, "Matanao");

        let invalid = resolve_admin_barangay(&app, "Unknown Nonexistent Site");
        assert!(invalid.is_err());
    }

    #[tokio::test]
    async fn barangay_visit_rbac_enforces_view_encode_and_admin_roles() {
        let state = Arc::new(RwLock::new(seed_data()));
        let sample = BarangayVisitPayload {
            barangay: "Asbang, Matanao".to_string(),
            visit_date: Some("2026-11-16".to_string()),
            remarks: "Quarterly visit".to_string(),
        };

        // tech.santos only has tech-barangay (View Only) -> create forbidden
        let view_auth = auth_for(&state, "tech.santos");
        let denied_create = create_barangay_visit(
            State(state.clone()),
            view_auth,
            Json(sample.clone()),
        )
        .await
        .into_response();
        assert_eq!(denied_create.status(), StatusCode::FORBIDDEN);

        // Grant tech-barangay-edit to tech.santos -> can create, still cannot edit/delete (admin only)
        {
            let mut app = state.write().unwrap();
            if let Some(u) = app.personnel_accounts.iter_mut().find(|u| u.username == "tech.santos") {
                u.allowed_subtabs.push("tech-barangay-edit".to_string());
            }
        }
        let enc_auth = auth_for(&state, "tech.santos");
        let ok_create = create_barangay_visit(
            State(state.clone()),
            enc_auth.clone(),
            Json(sample.clone()),
        )
        .await
        .into_response();
        assert_eq!(ok_create.status(), StatusCode::CREATED);
        let created_visit: BarangayVisit = json_body(ok_create).await;
        assert_eq!(created_visit.encoded_by, "Reynaldo Santos");

        let denied_edit = update_barangay_visit(
            State(state.clone()),
            enc_auth.clone(),
            Path(created_visit.id.clone()),
            Json(sample.clone()),
        )
        .await
        .into_response();
        assert_eq!(denied_edit.status(), StatusCode::FORBIDDEN);

        let denied_del = delete_barangay_visit(
            State(state.clone()),
            enc_auth,
            Path(created_visit.id.clone()),
            admin_pw_headers("admin123"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(denied_del.status(), StatusCode::FORBIDDEN);

        // Admin can edit and delete
        let admin_auth = auth_for(&state, "admin");
        let ok_edit = update_barangay_visit(
            State(state.clone()),
            admin_auth.clone(),
            Path(created_visit.id.clone()),
            Json(sample),
        )
        .await
        .into_response();
        assert_eq!(ok_edit.status(), StatusCode::OK);

        let ok_del = delete_barangay_visit(
            State(state.clone()),
            admin_auth,
            Path(created_visit.id),
            admin_pw_headers("admin123"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(ok_del.status(), StatusCode::NO_CONTENT);
    }

    #[tokio::test]
    async fn barangay_visit_lifecycle_and_admin_sync() {
        let state = Arc::new(RwLock::new(seed_data()));
        let admin_auth = auth_for(&state, "admin");

        // Create visit
        let create_resp = create_barangay_visit(
            State(state.clone()),
            admin_auth.clone(),
            Json(BarangayVisitPayload {
                barangay: "Asbang, Matanao".to_string(),
                visit_date: Some("2026-11-16".to_string()),
                remarks: "Quarterly solar inspection completed.".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(create_resp.status(), StatusCode::CREATED);

        {
            let app = state.read().unwrap();
            assert_eq!(app.barangay_visits.len(), 1);
            assert_eq!(app.barangay_visits[0].id, "VISIT-001");
            assert_eq!(app.barangay_visits[0].municipality, "Matanao");
            assert_eq!(app.barangay_visits[0].encoded_by, "DASURECO SBU Administrator");
        }

        // Delete Barangay in Admin should be blocked while referenced by VISIT-001
        let bgy_id = {
            let app = state.read().unwrap();
            app.barangays_list
                .iter()
                .find(|b| b.name == "Asbang, Matanao")
                .unwrap()
                .id
                .clone()
        };
        let del_bgy_err = delete_barangay(
            State(state.clone()),
            admin_auth.clone(),
            Path(bgy_id.clone()),
        )
        .await;
        assert!(del_bgy_err.is_err());

        // Rename Barangay in Admin should cascade to barangay_visits
        let renamed = update_barangay(
            State(state.clone()),
            admin_auth.clone(),
            Path(bgy_id.clone()),
            Json(UpdateBarangayPayload {
                name: "Asbang Upper, Matanao".to_string(),
                municipality: Some("Matanao South".to_string()),
            }),
        )
        .await
        .expect("Rename should succeed");
        assert_eq!(renamed.0.name, "Asbang Upper, Matanao");

        {
            let app = state.read().unwrap();
            assert_eq!(app.barangay_visits[0].barangay, "Asbang Upper, Matanao");
            assert_eq!(app.barangay_visits[0].municipality, "Matanao South");
        }

        // Edit visit as admin
        let update_resp = update_barangay_visit(
            State(state.clone()),
            admin_auth.clone(),
            Path("VISIT-001".to_string()),
            Json(BarangayVisitPayload {
                barangay: "Asbang Upper, Matanao".to_string(),
                visit_date: Some("2026-11-17".to_string()),
                remarks: "Updated remarks after audit.".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(update_resp.status(), StatusCode::OK);

        // Delete visit as admin
        let delete_resp = delete_barangay_visit(
            State(state.clone()),
            admin_auth,
            Path("VISIT-001".to_string()),
            admin_pw_headers("admin123"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(delete_resp.status(), StatusCode::NO_CONTENT);
        assert!(state.read().unwrap().barangay_visits.is_empty());
    }

    #[tokio::test]
    async fn unit_inspections_inherits_date_sorts_newest_first_and_filters_inclusively() {
        let mut app = seed_data();
        let mk_photo = |id: &str, ts: &str| ProofPhoto {
            id: id.to_string(),
            label: "Unit Proof".to_string(),
            photo_url: "data:image/png;base64,iVBORw0KGgo=".to_string(),
            timestamp: ts.to_string(),
        };
        let mk_unit = |id: &str, owner: &str, ts: &str, insp: Option<&str>| UnitFinding {
            id: id.to_string(),
            finding_category: "operational".to_string(),
            owner_name: owner.to_string(),
            item_inspected: "System Unit".to_string(),
            item_other_specify: None,
            serial_number: format!("SN-{}", id),
            location: "Brgy. Bolton".to_string(),
            proof_photos: vec![mk_photo(id, ts)],
            remarks: "Operational".to_string(),
            recorded_by: Some("Engr. Jerry Dela Cruz".to_string()),
            recorded_at: ts.to_string(),
            inspection_date: insp.map(|s| s.to_string()),
        };

        app.service_memos = vec![
            ServiceMemo {
                id: "SM-TEST-002".to_string(),
                memo_number: "SM-2026-002".to_string(),
                memo_type: "dasureco".to_string(),
                title: "Routine Calibration".to_string(),
                incident_description: "Test".to_string(),
                assigned_personnel: vec!["Engr. Jerry Dela Cruz".to_string()],
                project_batch: "Batch 2".to_string(),
                barangays: vec!["Brgy. Bolton".to_string()],
                nature_of_request: vec!["Maintenance & Calibration".to_string()],
                priority: "medium".to_string(),
                units_for_inspection: 4,
                date_created: "2026-11-05".to_string(),
                date_attended: Some("2026-11-08".to_string()),
                status: "attended".to_string(),
                findings_operational: 4,
                findings_tampered: 0,
                findings_battery_replacement: 0,
                findings_unit_replacement: 0,
                findings_fire_damaged: 0,
                findings_other: 0,
                findings_notes: None,
                contractor_fee: None,
                contractor_receipt_no: None,
                is_paid: None,
                proof_photos: vec![],
                unit_findings: vec![
                    mk_unit("UF-1", "Owner 1", "2026-11-08 10:15", Some("2026-11-08")),
                    mk_unit("UF-2", "Owner 2", "2026-11-08 11:20", Some("2026-11-08")),
                    mk_unit("UF-3", "Owner 3", "2026-11-08 13:05", Some("2026-11-08")),
                    mk_unit("UF-4", "Owner 4", "2026-11-08 14:25", Some("2026-11-08")),
                ],
            },
            ServiceMemo {
                id: "SM-TEST-004".to_string(),
                memo_number: "SM-2026-004".to_string(),
                memo_type: "menba".to_string(),
                title: "Drop Wire Restringing".to_string(),
                incident_description: "Test".to_string(),
                assigned_personnel: vec!["Eduardo Morales".to_string()],
                project_batch: "Batch 2".to_string(),
                barangays: vec!["Brgy. Manga".to_string()],
                nature_of_request: vec!["Line Breakdown".to_string()],
                priority: "high".to_string(),
                units_for_inspection: 1,
                date_created: "2026-11-02".to_string(),
                date_attended: Some("2026-11-04".to_string()),
                status: "paid".to_string(),
                findings_operational: 1,
                findings_tampered: 0,
                findings_battery_replacement: 0,
                findings_unit_replacement: 0,
                findings_fire_damaged: 0,
                findings_other: 0,
                findings_notes: None,
                contractor_fee: Some(3500.0),
                contractor_receipt_no: Some("OR-77491".to_string()),
                is_paid: Some(true),
                proof_photos: vec![],
                unit_findings: vec![
                    // Ensure fallback inherits parent date_attended when inspection_date is None
                    mk_unit("UF-5", "Lorna Macapagal", "2026-11-04 15:40", None),
                ],
            },
        ];
        let state = Arc::new(RwLock::new(app));
        let admin_auth = auth_for(&state, "admin");

        // Unfiltered: all 5 units sorted newest-first (2026-11-08 before 2026-11-04)
        let all_resp = list_unit_inspections(
            State(state.clone()),
            admin_auth.clone(),
            Query(UnitInspectionFilterParams {
                date_from: None,
                date_to: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(all_resp.status(), StatusCode::OK);
        let all_rows: Vec<UnitInspectionLog> = json_body(all_resp).await;
        assert_eq!(all_rows.len(), 5);
        assert_eq!(all_rows[0].inspection_date, "2026-11-08");
        assert_eq!(all_rows[4].inspection_date, "2026-11-04");
        assert_eq!(all_rows[4].memo_number, "SM-2026-004");

        // Inclusive lower bound: date_from = 2026-11-08 includes 2026-11-08, excludes 2026-11-04
        let from_resp = list_unit_inspections(
            State(state.clone()),
            admin_auth.clone(),
            Query(UnitInspectionFilterParams {
                date_from: Some("2026-11-08".to_string()),
                date_to: None,
            }),
        )
        .await
        .into_response();
        let from_nov8: Vec<UnitInspectionLog> = json_body(from_resp).await;
        assert_eq!(from_nov8.len(), 4);
        assert!(from_nov8.iter().all(|r| r.inspection_date == "2026-11-08"));

        // Inclusive upper bound: date_to = 2026-11-04 includes 2026-11-04, excludes 2026-11-08
        let to_resp = list_unit_inspections(
            State(state.clone()),
            admin_auth.clone(),
            Query(UnitInspectionFilterParams {
                date_from: None,
                date_to: Some("2026-11-04".to_string()),
            }),
        )
        .await
        .into_response();
        let to_nov4: Vec<UnitInspectionLog> = json_body(to_resp).await;
        assert_eq!(to_nov4.len(), 1);
        assert_eq!(to_nov4[0].inspection_date, "2026-11-04");

        // Inclusive range covering both
        let both_resp = list_unit_inspections(
            State(state),
            admin_auth,
            Query(UnitInspectionFilterParams {
                date_from: Some("2026-11-04".to_string()),
                date_to: Some("2026-11-08".to_string()),
            }),
        )
        .await
        .into_response();
        let both: Vec<UnitInspectionLog> = json_body(both_resp).await;
        assert_eq!(both.len(), 5);
    }

    #[tokio::test]
    async fn service_memos_start_empty_and_persist_without_reinjecting_mocks() {
        let temp_store = std::env::temp_dir().join(format!(
            "sbu_service_memos_test_{}.json",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&temp_store);

        let mut initial = seed_data();
        assert!(initial.service_memos.is_empty());
        load_service_memos_store(&mut initial, &temp_store);
        assert!(initial.service_memos.is_empty());

        let state = Arc::new(RwLock::new(initial));
        let admin_auth = auth_for(&state, "admin");
        let created = create_service_memo(
            State(state.clone()),
            admin_auth.clone(),
            Json(CreateMemoPayload {
                memo_number: "SM-2026-101".to_string(),
                memo_type: "dasureco".to_string(),
                title: "Field Check".to_string(),
                incident_description: "Verify unit".to_string(),
                assigned_personnel: vec!["Reynaldo Santos".to_string()],
                project_batch: "Batch 1".to_string(),
                barangays: vec!["Brgy. Asbang".to_string()],
                nature_of_request: vec!["Maintenance & Calibration".to_string()],
                priority: "high".to_string(),
                units_for_inspection: 1,
                contractor_fee: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(created.status(), StatusCode::CREATED);

        // Reloading from store recovers the created memo
        let mut reloaded = seed_data();
        load_service_memos_store(&mut reloaded, &temp_store);
        assert_eq!(reloaded.service_memos.len(), 1);
        assert_eq!(reloaded.service_memos[0].memo_number, "SM-2026-101");

        // Delete the memo (clearing persisted storage) and reload -> remains empty (no SM-2026-004!)
        let del_resp = delete_service_memo(
            State(state),
            admin_auth,
            Path("SM-2026-101".to_string()),
            admin_pw_headers("admin123"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(del_resp.status(), StatusCode::OK);

        let mut cleared_reload = seed_data();
        load_service_memos_store(&mut cleared_reload, &temp_store);
        assert!(cleared_reload.service_memos.is_empty());
        let _ = std::fs::remove_file(&temp_store);
    }

    #[tokio::test]
    async fn monthly_reports_start_empty_and_persist_crud_lifecycle() {
        let mut initial = seed_data();
        let temp_store = std::env::temp_dir().join(format!(
            "sbu_monthly_reports_test_{}.json",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let _ = std::fs::remove_file(&temp_store);
        load_monthly_reports_store(&mut initial, &temp_store);

        let state = Arc::new(RwLock::new(initial));
        let admin_auth = auth_for(&state, "admin");

        // Fresh database starts completely empty with no hardcoded/seeded previous months
        let initial_resp = list_monthly_reports(State(state.clone()), admin_auth.clone())
            .await
            .into_response();
        assert_eq!(initial_resp.status(), StatusCode::OK);
        let initial_list: Vec<MonthlyReport> = json_body(initial_resp).await;
        assert!(initial_list.is_empty());
        {
            let app = state.read().unwrap();
            assert_eq!(
                app.institutional_docs
                    .iter()
                    .filter(|d| d.source_report_id.is_some())
                    .count(),
                0
            );
        }

        // Extract from .xlsx workbook and save first report with minutes
        let bytes = excel_parser::tests::build_sample_sbu_xlsx();
        let mut uploaded = excel_parser::parse_sbu_excel_workbook(&bytes, "sbu-dec-2025.xlsx")
            .expect("workbook should parse")
            .report;
        uploaded.meeting_minutes = Some(MeetingRecord {
            date: "2025-12-22".to_string(),
            venue: "DASURECO Main Boardroom".to_string(),
            attendees: vec!["CPA Lorna S. Balanquit".to_string()],
            highlights: vec!["Initial Excel upload verification.".to_string()],
            action_items: vec![],
        });

        let save_resp = save_monthly_report(
            State(state.clone()),
            admin_auth.clone(),
            Json(SaveMonthlyReportRequest {
                report: uploaded.clone(),
                save_mode: Some("overwrite".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(save_resp.status(), StatusCode::OK);

        // Save a new revision for 2025-12
        let mut revised = uploaded;
        revised.meeting_minutes = Some(MeetingRecord {
            date: "2025-12-29".to_string(),
            venue: "DASURECO Annex".to_string(),
            attendees: vec!["CPA Lorna S. Balanquit".to_string()],
            highlights: vec!["Revision audit sign-off".to_string()],
            action_items: vec![],
        });
        let resp = save_monthly_report(
            State(state.clone()),
            admin_auth.clone(),
            Json(SaveMonthlyReportRequest {
                report: revised,
                save_mode: Some("version".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(resp.status(), StatusCode::OK);

        let after_ver_resp = list_monthly_reports(State(state.clone()), admin_auth.clone())
            .await
            .into_response();
        let after_version: Vec<MonthlyReport> = json_body(after_ver_resp).await;
        assert_eq!(after_version.len(), 2);
        assert_eq!(after_version[0].id, "MR-2025-12");
        assert_eq!(after_version[1].id, "MR-2025-12-v2");

        // Wrong password and old hardcoded "admin" backdoor must fail with 401
        let unauth = delete_monthly_report(
            State(state.clone()),
            admin_auth.clone(),
            Path("MR-2025-12-v2".to_string()),
            HeaderMap::new(),
            Bytes::from_static(br#"{"password":"wrong"}"#),
        )
        .await
        .into_response();
        assert_eq!(unauth.status(), StatusCode::UNAUTHORIZED);

        let backdoor_unauth = delete_monthly_report(
            State(state.clone()),
            admin_auth.clone(),
            Path("MR-2025-12-v2".to_string()),
            HeaderMap::new(),
            Bytes::from_static(br#"{"password":"admin"}"#),
        )
        .await
        .into_response();
        assert_eq!(backdoor_unauth.status(), StatusCode::UNAUTHORIZED);

        // Valid admin password deletes the versioned report and persists removal
        let ok_del_v2 = delete_monthly_report(
            State(state.clone()),
            admin_auth.clone(),
            Path("MR-2025-12-v2".to_string()),
            HeaderMap::new(),
            Bytes::from_static(br#"{"password":"admin123"}"#),
        )
        .await
        .into_response();
        assert_eq!(ok_del_v2.status(), StatusCode::OK);

        let ok_del_v1 = delete_monthly_report(
            State(state.clone()),
            admin_auth.clone(),
            Path("MR-2025-12".to_string()),
            HeaderMap::new(),
            Bytes::from_static(br#"{"password":"admin123"}"#),
        )
        .await
        .into_response();
        assert_eq!(ok_del_v1.status(), StatusCode::OK);

        let after_del_resp = list_monthly_reports(State(state), admin_auth)
            .await
            .into_response();
        let after_delete: Vec<MonthlyReport> = json_body(after_del_resp).await;
        assert!(after_delete.is_empty());

        // Reloading from persisted store must stay completely empty (never repopulate seed months)
        let mut reloaded = seed_data();
        load_monthly_reports_store(&mut reloaded, &temp_store);
        assert!(reloaded.monthly_reports.is_empty());

        let _ = std::fs::remove_file(&temp_store);
    }

    #[test]
    fn excel_workbook_parser_extracts_all_four_sheets_and_validates() {
        let bytes = excel_parser::tests::build_sample_sbu_xlsx();
        let outcome = excel_parser::parse_sbu_excel_workbook(&bytes, "sbu-dec-2025.xlsx")
            .expect("workbook should parse");
        assert_eq!(outcome.report.period, "2025-12");
        assert_eq!(outcome.report.label, "December 2025");
        assert_eq!(
            outcome.sheets_parsed,
            vec!["Current TB", "BS", "IS", "CF"]
        );

        let validation = validate_monthly_report(&outcome.report);
        let cash_check = validation
            .checks
            .iter()
            .find(|c| c.key == "ending_cash_gl")
            .expect("ending_cash_gl check should run when 100-200 and CASH BALANCE, END exist");
        assert!(cash_check.passed, "ending_cash_gl failed: {}", cash_check.message);
        let eq_check = validation
            .checks
            .iter()
            .find(|c| c.key == "balance_sheet_eq")
            .unwrap();
        assert!(eq_check.passed, "balance_sheet_eq failed: {}", eq_check.message);
    }

    #[tokio::test]
    async fn field_travel_lifecycle_sequencing_immutability_and_amendment() {
        let state = Arc::new(RwLock::new(seed_data()));
        let coord_auth = auth_for(&state, "engr.delacruz");

        // 1. Creating a Draft still generates a unique non-reusable SBU-TR-YYYY-XXXX
        let draft_resp = create_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Json(CreateTravelPayload {
                coordinator_username: None,
                start_date: "2026-11-24".to_string(),
                end_date: "2026-11-25".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "SBU Service Vehicle".to_string(),
                general_purpose: "Draft Field Check".to_string(),
                general_remarks: "".to_string(),
                save_as_draft: true,
                itinerary_items: vec![
                    ItineraryItemInput {
                        itinerary_id: None,
                        visit_date: "2026-11-24".to_string(),
                        start_time: "14:00".to_string(),
                        end_time: "16:30".to_string(),
                        project_batch: "".to_string(), // inherits default_project_batch
                        barangay: "Binaton, Digos".to_string(),
                        planned_activities: "Afternoon meter audit".to_string(),
                        is_overnight: false,
                        remarks: "PM stop".to_string(),
                    },
                    ItineraryItemInput {
                        itinerary_id: None,
                        visit_date: "2026-11-24".to_string(),
                        start_time: "08:00".to_string(),
                        end_time: "11:00".to_string(),
                        project_batch: "Window 2 - Yamog".to_string(),
                        barangay: "Goma, Digos".to_string(),
                        planned_activities: "Morning inverter check".to_string(),
                        is_overnight: true,
                        remarks: "AM stop".to_string(),
                    },
                ],
            }),
        )
        .await
        .into_response();
        assert_eq!(draft_resp.status(), StatusCode::CREATED);

        let created_id = {
            let app = state.read().unwrap();
            let sched = app
                .travel_schedules
                .iter()
                .find(|s| s.general_purpose == "Draft Field Check")
                .expect("Draft schedule created");
            assert_eq!(sched.status, "Draft");
            assert_eq!(sched.coordinator_name, "Engr. Jerry Dela Cruz");
            assert!(sched.travel_id.starts_with("SBU-TR-2026-"));
            // Chronological sort: 08:00 Goma before 14:00 Binaton
            assert_eq!(sched.itinerary_items[0].start_time, "08:00");
            assert_eq!(sched.itinerary_items[0].barangay, "Goma, Digos");
            assert_eq!(sched.itinerary_items[0].project_batch, "Window 2 - Yamog");
            assert_eq!(sched.itinerary_items[1].start_time, "14:00");
            assert_eq!(sched.itinerary_items[1].project_batch, "Window 1");
            sched.travel_id.clone()
        };

        // 2. Lookup & linking must reject Draft schedules
        let lookup_draft = lookup_travel_schedule_for_allowance(
            State(state.clone()),
            coord_auth.clone(),
            Query(TravelLookupQuery {
                travel_id: created_id.clone(),
            }),
        )
        .await
        .into_response();
        assert_eq!(lookup_draft.status(), StatusCode::CONFLICT);

        let link_draft = create_allowance_request_from_travel(
            State(state.clone()),
            coord_auth.clone(),
            Path(created_id.clone()),
            Json(CreateAllowanceFromTravelPayload {
                amount: 1500.0,
                remarks: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(link_draft.status(), StatusCode::CONFLICT);

        // 3. Invalid itinerary date outside [start_date, end_date] must be rejected
        let bad_date = update_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Path(created_id.clone()),
            Json(UpdateTravelPayload {
                start_date: "2026-11-24".to_string(),
                end_date: "2026-11-25".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "SBU Service Vehicle".to_string(),
                general_purpose: "Draft Field Check".to_string(),
                general_remarks: "".to_string(),
                save_as_draft: false,
                itinerary_items: vec![ItineraryItemInput {
                    itinerary_id: None,
                    visit_date: "2026-11-26".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "10:00".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Goma, Digos".to_string(),
                    planned_activities: "Out of range".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                }],
            }),
        )
        .await
        .into_response();
        assert_eq!(bad_date.status(), StatusCode::BAD_REQUEST);

        // 4. Finalize Draft -> Saved - Awaiting Travel Allowance Request
        let finalize_resp = update_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Path(created_id.clone()),
            Json(UpdateTravelPayload {
                start_date: "2026-11-24".to_string(),
                end_date: "2026-11-25".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "SBU Service Vehicle".to_string(),
                general_purpose: "Finalized Field Inspection".to_string(),
                general_remarks: "Ready for allowance".to_string(),
                save_as_draft: false,
                itinerary_items: vec![ItineraryItemInput {
                    itinerary_id: None,
                    visit_date: "2026-11-24".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "11:00".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Goma, Digos".to_string(),
                    planned_activities: "Inspect SHS units".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                }],
            }),
        )
        .await
        .into_response();
        assert_eq!(finalize_resp.status(), StatusCode::OK);

        // Lookup now succeeds
        let lookup_saved = lookup_travel_schedule_for_allowance(
            State(state.clone()),
            coord_auth.clone(),
            Query(TravelLookupQuery {
                travel_id: created_id.clone(),
            }),
        )
        .await
        .into_response();
        assert_eq!(lookup_saved.status(), StatusCode::OK);

        // 5. Link to Travel Allowance Request -> status becomes Linked to Travel Allowance Request
        let link_ok = create_allowance_request_from_travel(
            State(state.clone()),
            coord_auth.clone(),
            Path(created_id.clone()),
            Json(CreateAllowanceFromTravelPayload {
                amount: 2400.0,
                remarks: Some("2-day field allowance".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(link_ok.status(), StatusCode::CREATED);

        // 6. Silent PUT edit is blocked once linked
        let silent_edit = update_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Path(created_id.clone()),
            Json(UpdateTravelPayload {
                start_date: "2026-11-24".to_string(),
                end_date: "2026-11-25".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "Motorcycle".to_string(),
                general_purpose: "Silent change".to_string(),
                general_remarks: "".to_string(),
                save_as_draft: false,
                itinerary_items: vec![ItineraryItemInput {
                    itinerary_id: None,
                    visit_date: "2026-11-24".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "11:00".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Goma, Digos".to_string(),
                    planned_activities: "Inspect SHS units".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                }],
            }),
        )
        .await
        .into_response();
        assert_eq!(silent_edit.status(), StatusCode::CONFLICT);

        // 7. Explicit Amend requires reason, logs diff, and sets status to Amended
        let amend_no_reason = amend_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Path(created_id.clone()),
            Json(AmendTravelPayload {
                reason: "   ".to_string(),
                start_date: "2026-11-24".to_string(),
                end_date: "2026-11-25".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "Motorcycle".to_string(),
                general_purpose: "Finalized Field Inspection".to_string(),
                general_remarks: "".to_string(),
                itinerary_items: vec![ItineraryItemInput {
                    itinerary_id: None,
                    visit_date: "2026-11-24".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "11:00".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Goma, Digos".to_string(),
                    planned_activities: "Inspect SHS units".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                }],
            }),
        )
        .await
        .into_response();
        assert_eq!(amend_no_reason.status(), StatusCode::BAD_REQUEST);

        let amend_ok = amend_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Path(created_id.clone()),
            Json(AmendTravelPayload {
                reason: "Service vehicle unavailable; switched to motorcycle and added afternoon stop.".to_string(),
                start_date: "2026-11-24".to_string(),
                end_date: "2026-11-25".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "Motorcycle".to_string(),
                general_purpose: "Finalized Field Inspection".to_string(),
                general_remarks: "Updated remarks".to_string(),
                itinerary_items: vec![
                    ItineraryItemInput {
                        itinerary_id: None,
                        visit_date: "2026-11-24".to_string(),
                        start_time: "08:00".to_string(),
                        end_time: "11:00".to_string(),
                        project_batch: "Window 1".to_string(),
                        barangay: "Goma, Digos".to_string(),
                        planned_activities: "Inspect SHS units".to_string(),
                        is_overnight: false,
                        remarks: "".to_string(),
                    },
                    ItineraryItemInput {
                        itinerary_id: None,
                        visit_date: "2026-11-25".to_string(),
                        start_time: "09:00".to_string(),
                        end_time: "12:00".to_string(),
                        project_batch: "Window 2 - Yamog".to_string(),
                        barangay: "Asbang, Matanao".to_string(),
                        planned_activities: "Follow-up battery check".to_string(),
                        is_overnight: false,
                        remarks: "".to_string(),
                    },
                ],
            }),
        )
        .await
        .into_response();
        assert_eq!(amend_ok.status(), StatusCode::OK);

        {
            let app = state.read().unwrap();
            let amended = app.travel_schedules.iter().find(|s| s.travel_id == created_id).unwrap();
            assert_eq!(amended.status, "Amended");
            assert_eq!(amended.amendment_logs.len(), 1);
            assert!(amended.amendment_logs[0]
                .changes
                .iter()
                .any(|c| c.contains("Transportation: SBU Service Vehicle -> Motorcycle")));
        }

        // 8. Linked schedule cannot be cancelled until unlinked; unlinked draft can be cancelled & ID is never reused
        let cancel_linked_err = cancel_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Path(created_id.clone()),
            Json(CancelTravelPayload {
                reason: Some("Weather advisory".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(cancel_linked_err.status(), StatusCode::CONFLICT);

        let cancel_unlinked_ok = cancel_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Path("SBU-TR-2026-0002".to_string()),
            Json(CancelTravelPayload {
                reason: Some("Weather advisory".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(cancel_unlinked_ok.status(), StatusCode::OK);

        let next_resp = create_travel_schedule(
            State(state.clone()),
            coord_auth,
            Json(CreateTravelPayload {
                coordinator_username: None,
                start_date: "2026-11-28".to_string(),
                end_date: "2026-11-28".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "SBU Service Vehicle".to_string(),
                general_purpose: "Post-cancel new schedule".to_string(),
                general_remarks: "".to_string(),
                save_as_draft: true,
                itinerary_items: vec![],
            }),
        )
        .await
        .into_response();
        assert_eq!(next_resp.status(), StatusCode::CREATED);

        let app = state.read().unwrap();
        let next_sched = app
            .travel_schedules
            .iter()
            .find(|s| s.general_purpose == "Post-cancel new schedule")
            .unwrap();
        assert_ne!(next_sched.travel_id, created_id);
        let (_, prev_seq) = parse_travel_tr_number(&created_id).unwrap();
        let (_, next_seq) = parse_travel_tr_number(&next_sched.travel_id).unwrap();
        assert_eq!(next_seq, prev_seq + 1);
    }

    #[tokio::test]
    async fn travel_allowance_module_b_lifecycle_rates_and_approval_guards() {
        let state = Arc::new(RwLock::new(seed_data()));
        let admin_auth = auth_for(&state, "admin");
        let mut coord_auth = auth_for(&state, "engr.delacruz");

        // 1. Admin configures allowance rates (base=1000, overnight=1.5x, gensan=1.25x, Malita=1.2x)
        let rate_resp = update_allowance_rates(
            State(state.clone()),
            admin_auth.clone(),
            Json(UpdateAllowanceRateConfigPayload {
                base_daily_rate: 1000.0,
                overnight_multiplier: 1.5,
                via_gensan_multiplier: 1.25,
                location_multipliers: vec![LocationRateMultiplierInput {
                    id: Some("LOC-01".to_string()),
                    location_name: "Malita".to_string(),
                    multiplier: 1.2,
                    notes: "Coastal route".to_string(),
                }],
            }),
        )
        .await
        .into_response();
        assert_eq!(rate_resp.status(), StatusCode::OK);

        // Non-admin cannot update allowance rates
        let rate_forbidden = update_allowance_rates(
            State(state.clone()),
            coord_auth.clone(),
            Json(UpdateAllowanceRateConfigPayload {
                base_daily_rate: 2000.0,
                overnight_multiplier: 1.5,
                via_gensan_multiplier: 1.2,
                location_multipliers: vec![],
            }),
        )
        .await
        .into_response();
        assert_eq!(rate_forbidden.status(), StatusCode::FORBIDDEN);

        // 2. Coordinator creates a Saved schedule (SBU-TR) for Malita (1 day normal, 1 day overnight)
        let sched_resp = create_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Json(CreateTravelPayload {
                coordinator_username: None,
                start_date: "2026-12-01".to_string(),
                end_date: "2026-12-02".to_string(),
                default_project_batch: "NEA-PVM".to_string(),
                transportation: "SBU Service Vehicle".to_string(),
                general_purpose: "Malita Telemetry Audit".to_string(),
                general_remarks: "".to_string(),
                save_as_draft: false,
                itinerary_items: vec![
                    ItineraryItemInput {
                        itinerary_id: None,
                        visit_date: "2026-12-01".to_string(),
                        start_time: "08:00".to_string(),
                        end_time: "17:00".to_string(),
                        project_batch: "NEA-PVM".to_string(),
                        barangay: "Little Baguio, Malita".to_string(),
                        planned_activities: "Audit inverters".to_string(),
                        is_overnight: true,
                        remarks: "".to_string(),
                    },
                    ItineraryItemInput {
                        itinerary_id: None,
                        visit_date: "2026-12-02".to_string(),
                        start_time: "08:00".to_string(),
                        end_time: "12:00".to_string(),
                        project_batch: "NEA-PVM".to_string(),
                        barangay: "Pangaleon, Malita".to_string(),
                        planned_activities: "Meter read".to_string(),
                        is_overnight: false,
                        remarks: "".to_string(),
                    },
                ],
            }),
        )
        .await
        .into_response();
        assert_eq!(sched_resp.status(), StatusCode::CREATED);

        let tr_id = {
            let app = state.read().unwrap();
            app.travel_schedules
                .iter()
                .find(|s| s.general_purpose == "Malita Telemetry Audit")
                .unwrap()
                .travel_id
                .clone()
        };

        // 3. Save Draft TA request -> links and locks SBU-TR immediately
        let draft_ta_resp = create_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Json(CreateTravelAllowanceRequestPayload {
                travel_id: Some(tr_id.clone()),
                via_gensan: true,
                transportation: Some("SBU Service Vehicle".to_string()),
                route_details: "Digos -> Gensan -> Malita".to_string(),
                other_travel_details: "".to_string(),
                daily_allowances: vec![],
                incidental_fund: IncidentalFundRequest::default(),
                submit: false,
                remarks: None,
                amount: 0.0,
            }),
        )
        .await
        .into_response();
        assert_eq!(draft_ta_resp.status(), StatusCode::CREATED);

        let ta_id = {
            let app = state.read().unwrap();
            let sched = app.travel_schedules.iter().find(|s| s.travel_id == tr_id).unwrap();
            assert_eq!(sched.status, "Linked to Travel Allowance Request");
            let ta_id = sched.linked_allowance_request_id.clone().unwrap();
            assert!(ta_id.starts_with("SBU-TA-2026-"));
            let ta = app.travel_requests.iter().find(|r| r.id == ta_id).unwrap();
            assert_eq!(ta.status, "Draft");
            // Day 1 (overnight + gensan + Malita): 1000 * 1.5 * 1.25 * 1.2 = 2250.0
            // Day 2 (non-overnight + gensan + Malita): 1000 * 1.0 * 1.25 * 1.2 = 1500.0
            assert_eq!(ta.daily_allowances.len(), 2);
            assert!((ta.daily_allowances[0].policy_computed_amount - 2250.0).abs() < 0.01);
            assert!((ta.daily_allowances[1].policy_computed_amount - 1500.0).abs() < 0.01);
            ta_id
        };

        // 4. Duplicate TA creation against already-linked SBU-TR is rejected (409)
        let dup_resp = create_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Json(CreateTravelAllowanceRequestPayload {
                travel_id: Some(tr_id.clone()),
                via_gensan: false,
                transportation: None,
                route_details: "Dup".to_string(),
                other_travel_details: "".to_string(),
                daily_allowances: vec![],
                incidental_fund: IncidentalFundRequest::default(),
                submit: false,
                remarks: None,
                amount: 0.0,
            }),
        )
        .await
        .into_response();
        assert_eq!(dup_resp.status(), StatusCode::CONFLICT);

        // 5. Submit Draft -> For Approval (with incidental fund)
        let submit_resp = update_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Path(ta_id.clone()),
            Json(UpdateTravelAllowanceRequestPayload {
                via_gensan: true,
                transportation: Some("SBU Service Vehicle".to_string()),
                route_details: "Digos -> Gensan -> Malita".to_string(),
                other_travel_details: "Spare tools".to_string(),
                daily_allowances: vec![
                    DailyAllowanceInput {
                        visit_date: "2026-12-01".to_string(),
                        requested_amount: 2300.0,
                        remarks: "Extra meal stop".to_string(),
                    },
                    DailyAllowanceInput {
                        visit_date: "2026-12-02".to_string(),
                        requested_amount: 1500.0,
                        remarks: "".to_string(),
                    },
                ],
                incidental_fund: IncidentalFundRequest {
                    has_incidental: true,
                    purpose: "Toll and parking".to_string(),
                    requested_amount: 300.0,
                    remarks: "OR required".to_string(),
                },
                submit: true,
                remarks: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(submit_resp.status(), StatusCode::OK);

        // 6. Self-approval must be blocked (403 FORBIDDEN)
        // Temporarily grant engr.delacruz approver permission to prove self-approval guard still blocks!
        {
            let mut app = state.write().unwrap();
            let u = app
                .personnel_accounts
                .iter_mut()
                .find(|u| u.username == "engr.delacruz")
                .unwrap();
            u.allowed_subtabs.push("req-travel-allowance-approve".to_string());
        }
        coord_auth = auth_for(&state, "engr.delacruz");
        let self_approve = decide_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Path(ta_id.clone()),
            Json(DecideTravelAllowancePayload {
                decision: "approve".to_string(),
                remarks: "Self".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(self_approve.status(), StatusCode::FORBIDDEN);

        // 7. Return for Revision requires mandatory remarks (400 if blank, 200 with remarks)
        let return_no_remarks = decide_travel_request(
            State(state.clone()),
            admin_auth.clone(),
            Path(ta_id.clone()),
            Json(DecideTravelAllowancePayload {
                decision: "return".to_string(),
                remarks: "   ".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(return_no_remarks.status(), StatusCode::BAD_REQUEST);

        let return_ok = decide_travel_request(
            State(state.clone()),
            admin_auth.clone(),
            Path(ta_id.clone()),
            Json(DecideTravelAllowancePayload {
                decision: "return".to_string(),
                remarks: "Clarify extra meal stop".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(return_ok.status(), StatusCode::OK);

        // 8. Resubmit -> transitions to Resubmitted & increments version to 2
        let resub_ok = update_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Path(ta_id.clone()),
            Json(UpdateTravelAllowanceRequestPayload {
                via_gensan: true,
                transportation: Some("SBU Service Vehicle".to_string()),
                route_details: "Digos -> Gensan -> Malita".to_string(),
                other_travel_details: "Spare tools".to_string(),
                daily_allowances: vec![
                    DailyAllowanceInput {
                        visit_date: "2026-12-01".to_string(),
                        requested_amount: 2250.0,
                        remarks: "Aligned to policy".to_string(),
                    },
                    DailyAllowanceInput {
                        visit_date: "2026-12-02".to_string(),
                        requested_amount: 1500.0,
                        remarks: "".to_string(),
                    },
                ],
                incidental_fund: IncidentalFundRequest {
                    has_incidental: true,
                    purpose: "Toll and parking".to_string(),
                    requested_amount: 300.0,
                    remarks: "OR required".to_string(),
                },
                submit: true,
                remarks: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(resub_ok.status(), StatusCode::OK);

        {
            let app = state.read().unwrap();
            let ta = app.travel_requests.iter().find(|r| r.id == ta_id).unwrap();
            assert_eq!(ta.status, "Resubmitted");
            assert_eq!(ta.version, 2);
            assert!((ta.grand_total - 4050.0).abs() < 0.01);
        }

        // 9. Admin approves -> Approved; cannot cancel once Approved (409)
        let approve_ok = decide_travel_request(
            State(state.clone()),
            admin_auth,
            Path(ta_id.clone()),
            Json(DecideTravelAllowancePayload {
                decision: "approve".to_string(),
                remarks: "Aligned to policy.".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(approve_ok.status(), StatusCode::OK);

        let cancel_approved_err = cancel_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Path(ta_id.clone()),
            Json(CancelTravelAllowancePayload {
                reason: "Attempt cancel".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(cancel_approved_err.status(), StatusCode::CONFLICT);

        // 10. Cancel Draft TA releases SBU-TR and retires SBU-TA number permanently
        let sched2_resp = create_travel_schedule(
            State(state.clone()),
            coord_auth.clone(),
            Json(CreateTravelPayload {
                coordinator_username: None,
                start_date: "2026-12-05".to_string(),
                end_date: "2026-12-05".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "Motorcycle".to_string(),
                general_purpose: "Draft Release Test".to_string(),
                general_remarks: "".to_string(),
                save_as_draft: false,
                itinerary_items: vec![ItineraryItemInput {
                    itinerary_id: None,
                    visit_date: "2026-12-05".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "11:00".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Goma, Digos".to_string(),
                    planned_activities: "Inspect".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                }],
            }),
        )
        .await
        .into_response();
        assert_eq!(sched2_resp.status(), StatusCode::CREATED);

        let tr2_id = {
            let app = state.read().unwrap();
            app.travel_schedules
                .iter()
                .find(|s| s.general_purpose == "Draft Release Test")
                .unwrap()
                .travel_id
                .clone()
        };

        let ta2_resp = create_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Json(CreateTravelAllowanceRequestPayload {
                travel_id: Some(tr2_id.clone()),
                via_gensan: false,
                transportation: None,
                route_details: "Digos -> Goma".to_string(),
                other_travel_details: "".to_string(),
                daily_allowances: vec![],
                incidental_fund: IncidentalFundRequest::default(),
                submit: false,
                remarks: None,
                amount: 0.0,
            }),
        )
        .await
        .into_response();
        assert_eq!(ta2_resp.status(), StatusCode::CREATED);

        let ta2_id = {
            let app = state.read().unwrap();
            app.travel_schedules
                .iter()
                .find(|s| s.travel_id == tr2_id)
                .unwrap()
                .linked_allowance_request_id
                .clone()
                .unwrap()
        };

        let cancel_ta2 = cancel_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Path(ta2_id.clone()),
            Json(CancelTravelAllowancePayload {
                reason: "Rescheduling trip".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(cancel_ta2.status(), StatusCode::OK);

        // SBU-TR is released back to Saved - Awaiting Travel Allowance Request
        {
            let app = state.read().unwrap();
            let sched2 = app.travel_schedules.iter().find(|s| s.travel_id == tr2_id).unwrap();
            assert_eq!(sched2.status, "Saved - Awaiting Travel Allowance Request");
            assert!(sched2.linked_allowance_request_id.is_none());
        }

        // Re-creating TA on released SBU-TR issues next monotonic SBU-TA number (never reuses ta2_id)
        let ta3_resp = create_travel_request(
            State(state.clone()),
            coord_auth,
            Json(CreateTravelAllowanceRequestPayload {
                travel_id: Some(tr2_id.clone()),
                via_gensan: false,
                transportation: None,
                route_details: "Digos -> Goma".to_string(),
                other_travel_details: "".to_string(),
                daily_allowances: vec![],
                incidental_fund: IncidentalFundRequest::default(),
                submit: false,
                remarks: None,
                amount: 0.0,
            }),
        )
        .await
        .into_response();
        assert_eq!(ta3_resp.status(), StatusCode::CREATED);

        let app = state.read().unwrap();
        let ta3_id = app
            .travel_schedules
            .iter()
            .find(|s| s.travel_id == tr2_id)
            .unwrap()
            .linked_allowance_request_id
            .clone()
            .unwrap();
        assert_ne!(ta3_id, ta2_id);
        let (_, seq2) = parse_travel_ta_number(&ta2_id).unwrap();
        let (_, seq3) = parse_travel_ta_number(&ta3_id).unwrap();
        assert_eq!(seq3, seq2 + 1);
    }

    #[tokio::test]
    async fn travel_guardrails_amendment_resync_and_rbac_scope() {
        let state = Arc::new(RwLock::new(seed_data()));

        {
            let mut app = state.write().unwrap();
            let u = app
                .personnel_accounts
                .iter_mut()
                .find(|u| u.username == "tech.santos")
                .unwrap();
            u.allowed_subtabs.push("tech-travels".to_string());
            u.allowed_subtabs.push("req-travel-allowance".to_string());
        }

        let mut coord_auth = auth_for(&state, "engr.delacruz");
        let tech_auth = auth_for(&state, "tech.santos");
        let admin_auth = auth_for(&state, "admin");

        // 1. Access Control Scope (Section 9):
        // Non-admin coordinator without req-travel-allowance-approve sees ONLY own SBU-TR & SBU-TA even when requesting ?scope=all
        let tr_mine_resp = list_travel_schedules(
            State(state.clone()),
            coord_auth.clone(),
            Query(TravelListQuery {
                scope: Some("all".to_string()),
                search: None,
                status: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(tr_mine_resp.status(), StatusCode::OK);
        let tr_mine: Vec<FieldTravelSchedule> = json_body(tr_mine_resp).await;
        assert!(!tr_mine.is_empty());
        assert!(tr_mine
            .iter()
            .all(|s| s.coordinator_username.eq_ignore_ascii_case("engr.delacruz")));

        // tech.santos creates a private Draft SBU-TR and Draft SBU-TA
        let create_tech_tr = create_travel_schedule(
            State(state.clone()),
            tech_auth.clone(),
            Json(CreateTravelPayload {
                coordinator_username: None,
                start_date: "2026-12-01".to_string(),
                end_date: "2026-12-01".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "Motorcycle".to_string(),
                general_purpose: "Private Tech Draft".to_string(),
                general_remarks: "".to_string(),
                save_as_draft: false,
                itinerary_items: vec![ItineraryItemInput {
                    itinerary_id: None,
                    visit_date: "2026-12-01".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "12:00".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Asbang, Matanao".to_string(),
                    planned_activities: "Inspect".to_string(),
                    is_overnight: false,
                    remarks: "".to_string(),
                }],
            }),
        )
        .await
        .into_response();
        assert_eq!(create_tech_tr.status(), StatusCode::CREATED);
        let tech_tr: FieldTravelSchedule = json_body(create_tech_tr).await;

        // Lookup by another coordinator must fail (403)
        let foreign_lookup = lookup_travel_schedule_for_allowance(
            State(state.clone()),
            coord_auth.clone(),
            Query(TravelLookupQuery {
                travel_id: tech_tr.travel_id.clone(),
            }),
        )
        .await
        .into_response();
        assert_eq!(foreign_lookup.status(), StatusCode::FORBIDDEN);

        // tech.santos creates a Draft SBU-TA (so it is linked and Private Draft)
        let create_tech_draft_ta = create_travel_request(
            State(state.clone()),
            tech_auth.clone(),
            Json(CreateTravelAllowanceRequestPayload {
                travel_id: Some(tech_tr.travel_id.clone()),
                via_gensan: false,
                transportation: Some("Motorcycle".to_string()),
                route_details: "Digos -> Matanao".to_string(),
                other_travel_details: "".to_string(),
                daily_allowances: vec![],
                incidental_fund: IncidentalFundRequest::default(),
                submit: false,
                remarks: None,
                amount: 0.0,
            }),
        )
        .await
        .into_response();
        assert_eq!(create_tech_draft_ta.status(), StatusCode::CREATED);
        let tech_draft_ta: TravelAllowanceRequest = json_body(create_tech_draft_ta).await;

        // Coordinator engr.delacruz listing SBU-TA sees ONLY own records (never tech.santos's Draft or Approved)
        let coord_ta_list_resp = list_travel_requests(
            State(state.clone()),
            coord_auth.clone(),
            Query(TravelAllowanceListQuery {
                status: None,
                search: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(coord_ta_list_resp.status(), StatusCode::OK);
        let coord_ta_list: Vec<TravelAllowanceRequest> = json_body(coord_ta_list_resp).await;
        assert!(!coord_ta_list.iter().any(|r| r.id == tech_draft_ta.id));
        assert!(coord_ta_list.iter().all(|r| {
            r.coordinator_username.eq_ignore_ascii_case("engr.delacruz")
                || r.created_by_username.eq_ignore_ascii_case("engr.delacruz")
        }));

        // Coordinator fetching foreign SBU-TA directly is forbidden (403)
        let foreign_get = get_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Path(tech_draft_ta.id.clone()),
        )
        .await
        .into_response();
        assert_eq!(foreign_get.status(), StatusCode::FORBIDDEN);

        // Non-admin Approver sees submitted requests routed to approvers, NOT another coordinator's private Draft
        {
            let mut app = state.write().unwrap();
            let u = app
                .personnel_accounts
                .iter_mut()
                .find(|u| u.username == "engr.delacruz")
                .unwrap();
            u.allowed_subtabs.push("req-travel-allowance-approve".to_string());
        }
        coord_auth = auth_for(&state, "engr.delacruz");
        let approver_list_resp = list_travel_requests(
            State(state.clone()),
            coord_auth,
            Query(TravelAllowanceListQuery {
                status: None,
                search: None,
            }),
        )
        .await
        .into_response();
        let approver_list: Vec<TravelAllowanceRequest> = json_body(approver_list_resp).await;
        assert!(approver_list.iter().any(|r| r.id == "SBU-TA-2026-0001"));
        assert!(!approver_list.iter().any(|r| r.id == tech_draft_ta.id));

        // 2. Schedule Amendment Guardrail while linked to For Approval SBU-TA:
        // Submit tech_draft_ta -> For Approval
        let submit_tech_ta = update_travel_request(
            State(state.clone()),
            tech_auth.clone(),
            Path(tech_draft_ta.id.clone()),
            Json(UpdateTravelAllowanceRequestPayload {
                via_gensan: false,
                transportation: Some("Motorcycle".to_string()),
                route_details: "Digos -> Matanao".to_string(),
                other_travel_details: "".to_string(),
                daily_allowances: vec![],
                incidental_fund: IncidentalFundRequest::default(),
                submit: true,
                remarks: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(submit_tech_ta.status(), StatusCode::OK);

        // Now tech.santos amends the linked schedule to add an overnight stay and second day
        let amend_linked = amend_travel_schedule(
            State(state.clone()),
            tech_auth.clone(),
            Path(tech_tr.travel_id.clone()),
            Json(AmendTravelPayload {
                reason: "Extended inspection overnight".to_string(),
                start_date: "2026-12-01".to_string(),
                end_date: "2026-12-02".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "Motorcycle".to_string(),
                general_purpose: "Extended Inspection".to_string(),
                general_remarks: "".to_string(),
                itinerary_items: vec![
                    ItineraryItemInput {
                        itinerary_id: None,
                        visit_date: "2026-12-01".to_string(),
                        start_time: "08:00".to_string(),
                        end_time: "17:00".to_string(),
                        project_batch: "Window 1".to_string(),
                        barangay: "Asbang, Matanao".to_string(),
                        planned_activities: "Inspect".to_string(),
                        is_overnight: true,
                        remarks: "".to_string(),
                    },
                    ItineraryItemInput {
                        itinerary_id: None,
                        visit_date: "2026-12-02".to_string(),
                        start_time: "08:00".to_string(),
                        end_time: "12:00".to_string(),
                        project_batch: "Window 1".to_string(),
                        barangay: "Little Baguio, Malita".to_string(),
                        planned_activities: "Follow-up".to_string(),
                        is_overnight: false,
                        remarks: "".to_string(),
                    },
                ],
            }),
        )
        .await
        .into_response();
        assert_eq!(amend_linked.status(), StatusCode::OK);

        // Linked SBU-TA is automatically Returned for Revision and re-synced to 2 days (cannot be approved while stale)
        {
            let app = state.read().unwrap();
            let synced_ta = app
                .travel_requests
                .iter()
                .find(|r| r.id == tech_draft_ta.id)
                .unwrap();
            assert_eq!(synced_ta.status, "Returned for Revision");
            assert_eq!(synced_ta.daily_allowances.len(), 2);
            assert!(synced_ta.daily_allowances[0].is_overnight);
            assert_eq!(synced_ta.departure_date, "2026-12-01");
            assert_eq!(synced_ta.return_date, "2026-12-02");
        }

        // Resubmit re-synced TA -> Resubmitted, then Admin approves -> Approved
        let resubmit_tech_ta = update_travel_request(
            State(state.clone()),
            tech_auth,
            Path(tech_draft_ta.id.clone()),
            Json(UpdateTravelAllowanceRequestPayload {
                via_gensan: false,
                transportation: Some("Motorcycle".to_string()),
                route_details: "Digos -> Matanao -> Malita".to_string(),
                other_travel_details: "".to_string(),
                daily_allowances: vec![],
                incidental_fund: IncidentalFundRequest::default(),
                submit: true,
                remarks: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(resubmit_tech_ta.status(), StatusCode::OK);

        let approve_ta = decide_travel_request(
            State(state.clone()),
            admin_auth.clone(),
            Path(tech_draft_ta.id.clone()),
            Json(DecideTravelAllowancePayload {
                decision: "approve".to_string(),
                remarks: "Aligned with amended schedule.".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(approve_ta.status(), StatusCode::OK);

        // Amending an SBU-TR linked to an already-Approved SBU-TA must be blocked (409 CONFLICT)
        let amend_after_approve = amend_travel_schedule(
            State(state.clone()),
            admin_auth,
            Path(tech_tr.travel_id.clone()),
            Json(AmendTravelPayload {
                reason: "Late change after approval".to_string(),
                start_date: "2026-12-01".to_string(),
                end_date: "2026-12-02".to_string(),
                default_project_batch: "Window 1".to_string(),
                transportation: "Motorcycle".to_string(),
                general_purpose: "Extended Inspection".to_string(),
                general_remarks: "".to_string(),
                itinerary_items: vec![ItineraryItemInput {
                    itinerary_id: None,
                    visit_date: "2026-12-01".to_string(),
                    start_time: "08:00".to_string(),
                    end_time: "17:00".to_string(),
                    project_batch: "Window 1".to_string(),
                    barangay: "Asbang, Matanao".to_string(),
                    planned_activities: "Inspect".to_string(),
                    is_overnight: true,
                    remarks: "".to_string(),
                }],
            }),
        )
        .await
        .into_response();
        assert_eq!(amend_after_approve.status(), StatusCode::CONFLICT);
    }

    #[tokio::test]
    async fn travel_delete_lifecycle_and_integrity_guards() {
        let state = Arc::new(RwLock::new(seed_data()));
        let coord_auth = auth_for(&state, "engr.delacruz");
        let admin_auth = auth_for(&state, "admin");
        let tech_auth = auth_for(&state, "tech.santos");

        let valid_pw_body = Bytes::from_static(br#"{"password":"admin123"}"#);
        let backdoor_pw_body = Bytes::from_static(br#"{"password":"admin"}"#);
        let wrong_pw_body = Bytes::from_static(br#"{"password":"wrong"}"#);

        // 0. Non-admin permanent deletes are strictly forbidden (403) even with valid admin password
        let non_admin_del_ta = delete_travel_request(
            State(state.clone()),
            coord_auth.clone(),
            Path("SBU-TA-2026-0003".to_string()),
            HeaderMap::new(),
            valid_pw_body.clone(),
        )
        .await
        .into_response();
        assert_eq!(non_admin_del_ta.status(), StatusCode::FORBIDDEN);

        let tech_del_ta = delete_travel_request(
            State(state.clone()),
            tech_auth,
            Path("SBU-TA-2026-0002".to_string()),
            HeaderMap::new(),
            valid_pw_body.clone(),
        )
        .await
        .into_response();
        assert_eq!(tech_del_ta.status(), StatusCode::FORBIDDEN);

        let non_admin_del_tr = delete_travel_schedule(
            State(state.clone()),
            coord_auth,
            Path("SBU-TR-2026-0001".to_string()),
            HeaderMap::new(),
            valid_pw_body.clone(),
        )
        .await
        .into_response();
        assert_eq!(non_admin_del_tr.status(), StatusCode::FORBIDDEN);

        // 1. Missing, wrong, or hardcoded "admin" password must fail with 401 UNAUTHORIZED
        let missing_pw_ta = delete_travel_request(
            State(state.clone()),
            admin_auth.clone(),
            Path("SBU-TA-2026-0003".to_string()),
            HeaderMap::new(),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(missing_pw_ta.status(), StatusCode::UNAUTHORIZED);

        let wrong_pw_tr = delete_travel_schedule(
            State(state.clone()),
            admin_auth.clone(),
            Path("SBU-TR-2026-0001".to_string()),
            HeaderMap::new(),
            wrong_pw_body,
        )
        .await
        .into_response();
        assert_eq!(wrong_pw_tr.status(), StatusCode::UNAUTHORIZED);

        let backdoor_pw_tr = delete_travel_schedule(
            State(state.clone()),
            admin_auth.clone(),
            Path("SBU-TR-2026-0001".to_string()),
            HeaderMap::new(),
            backdoor_pw_body,
        )
        .await
        .into_response();
        assert_eq!(backdoor_pw_tr.status(), StatusCode::UNAUTHORIZED);

        // 2. Cannot delete SBU-TR while linked to active SBU-TA (409 CONFLICT)
        let linked_delete_tr = delete_travel_schedule(
            State(state.clone()),
            admin_auth.clone(),
            Path("SBU-TR-2026-0005".to_string()),
            HeaderMap::new(),
            valid_pw_body.clone(),
        )
        .await
        .into_response();
        assert_eq!(linked_delete_tr.status(), StatusCode::CONFLICT);

        // 3. Admin deletes unapproved SBU-TA-2026-0003 with valid admin password -> releases SBU-TR-2026-0005
        let delete_ta_ok = delete_travel_request(
            State(state.clone()),
            admin_auth.clone(),
            Path("SBU-TA-2026-0003".to_string()),
            HeaderMap::new(),
            valid_pw_body.clone(),
        )
        .await
        .into_response();
        assert_eq!(delete_ta_ok.status(), StatusCode::OK);
        {
            let app = state.read().unwrap();
            assert!(!app.travel_requests.iter().any(|r| r.id == "SBU-TA-2026-0003"));
            let sched5 = app
                .travel_schedules
                .iter()
                .find(|s| s.travel_id == "SBU-TR-2026-0005")
                .unwrap();
            assert_eq!(sched5.status, "Saved - Awaiting Travel Allowance Request");
            assert!(sched5.linked_allowance_request_id.is_none());
            // TA sequence counter remains >= 3 (never decremented/reused)
            assert!(*app.ta_sequence_counters.get(&2026).unwrap() >= 3);
        }

        // 4. Now unlinked SBU-TR-2026-0005 can be deleted cleanly while keeping TR sequence monotonic
        let delete_tr_ok = delete_travel_schedule(
            State(state.clone()),
            admin_auth.clone(),
            Path("SBU-TR-2026-0005".to_string()),
            HeaderMap::new(),
            valid_pw_body.clone(),
        )
        .await
        .into_response();
        assert_eq!(delete_tr_ok.status(), StatusCode::OK);
        {
            let app = state.read().unwrap();
            assert!(!app.travel_schedules.iter().any(|s| s.travel_id == "SBU-TR-2026-0005"));
            assert!(*app.travel_sequence_counters.get(&2026).unwrap() >= 5);
        }

        // 5. Admin can delete even an Approved SBU-TA and release its schedule
        let admin_delete_approved = delete_travel_request(
            State(state.clone()),
            admin_auth,
            Path("SBU-TA-2026-0002".to_string()),
            HeaderMap::new(),
            valid_pw_body,
        )
        .await
        .into_response();
        assert_eq!(admin_delete_approved.status(), StatusCode::OK);
        let app = state.read().unwrap();
        assert!(!app.travel_requests.iter().any(|r| r.id == "SBU-TA-2026-0002"));
        let sched4 = app
            .travel_schedules
            .iter()
            .find(|s| s.travel_id == "SBU-TR-2026-0004")
            .unwrap();
        assert_eq!(sched4.status, "Saved - Awaiting Travel Allowance Request");
    }

    #[tokio::test]
    async fn load_collection_rbac_validation_and_persistence() {
        let temp_store = std::env::temp_dir().join(format!(
            "sbu_load_collections_test_{}.json",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(1)
        ));
        let _ = std::fs::remove_file(&temp_store);

        let mut initial = seed_data();
        assert!(!initial.load_collections.is_empty());

        let test_hash = auth::hash_password("pass1234").unwrap();
        // Add test accounts: View Only, Can Input, and No Access
        initial.personnel_accounts.push(PersonnelAccount {
            id: "PERS-LC-VIEW".to_string(),
            name: "Viewer User".to_string(),
            username: "lc.viewer".to_string(),
            password: test_hash.clone(),
            personnel_type: "Finance & Billing Officer".to_string(),
            contact: "0900".to_string(),
            allowed_subtabs: vec!["fin-load-collection".to_string()],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-11-17".to_string(),
        });
        initial.personnel_accounts.push(PersonnelAccount {
            id: "PERS-LC-EDIT".to_string(),
            name: "Encoder User".to_string(),
            username: "lc.encoder".to_string(),
            password: test_hash,
            personnel_type: "Finance & Billing Officer".to_string(),
            contact: "0901".to_string(),
            allowed_subtabs: vec![
                "fin-load-collection".to_string(),
                "fin-load-collection-edit".to_string(),
            ],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-11-17".to_string(),
        });

        load_load_collections_store(&mut initial, &temp_store);
        let state = Arc::new(RwLock::new(initial));

        let no_access_auth = auth_for(&state, "menba.lead");
        let view_auth = auth_for(&state, "lc.viewer");
        let edit_auth = auth_for(&state, "lc.encoder");
        let admin_auth = auth_for(&state, "admin");

        // 1. No Access user cannot list
        let denied_list = list_load_collections(State(state.clone()), no_access_auth)
            .await
            .into_response();
        assert_eq!(denied_list.status(), StatusCode::FORBIDDEN);

        // 2. View-Only user can list, but cannot create
        let ok_list = list_load_collections(State(state.clone()), view_auth.clone())
            .await
            .into_response();
        assert_eq!(ok_list.status(), StatusCode::OK);

        let sample_payload = LoadCollectionPayload {
            ref_no: None,
            project_batch: "Window 1".to_string(),
            barangay: "Goma, Digos".to_string(),
            agent_code: "AGT-DIG-09".to_string(),
            date_paid: "2026-11-17".to_string(),
            si_number: "SI-2026-9901".to_string(),
            amount: 4250.5,
            particulars: "Load".to_string(),
            remarks: "Test load remittance".to_string(),
            load_reference: "LD-REF-9901".to_string(),
        };

        let view_create = create_load_collection(
            State(state.clone()),
            view_auth,
            Json(sample_payload.clone()),
        )
        .await
        .into_response();
        assert_eq!(view_create.status(), StatusCode::FORBIDDEN);

        // 3. Can-Input user can create and update
        let create_ok = create_load_collection(
            State(state.clone()),
            edit_auth.clone(),
            Json(sample_payload.clone()),
        )
        .await
        .into_response();
        assert_eq!(create_ok.status(), StatusCode::CREATED);
        let created_rec: LoadCollectionRecord = json_body(create_ok).await;
        assert_eq!(created_rec.encoded_by, "Encoder User");
        assert!(created_rec.ref_no.starts_with("LC-"));

        let mut update_payload = sample_payload.clone();
        update_payload.amount = 5100.0;
        update_payload.particulars = "Loan Payment".to_string();
        update_payload.load_reference = "".to_string();
        let update_ok = update_load_collection(
            State(state.clone()),
            edit_auth.clone(),
            Path(created_rec.id.clone()),
            Json(update_payload),
        )
        .await
        .into_response();
        assert_eq!(update_ok.status(), StatusCode::OK);

        // Load Reference must still be required when Particulars == "Load"
        let mut missing_load_ref = sample_payload;
        missing_load_ref.load_reference = "".to_string();
        let bad_load_req = create_load_collection(
            State(state.clone()),
            edit_auth.clone(),
            Json(missing_load_ref),
        )
        .await
        .into_response();
        assert_eq!(bad_load_req.status(), StatusCode::BAD_REQUEST);

        // 4. Non-admin cannot delete; admin delete requires valid admin password
        let ok_pw_body = Bytes::from_static(br#"{"password":"admin123"}"#);
        let del_non_admin = delete_load_collection(
            State(state.clone()),
            edit_auth,
            Path(created_rec.id.clone()),
            HeaderMap::new(),
            ok_pw_body.clone(),
        )
        .await
        .into_response();
        assert_eq!(del_non_admin.status(), StatusCode::FORBIDDEN);

        let bad_pw_body = Bytes::from_static(br#"{"password":"wrong"}"#);
        let del_unauth = delete_load_collection(
            State(state.clone()),
            admin_auth.clone(),
            Path(created_rec.id.clone()),
            HeaderMap::new(),
            bad_pw_body,
        )
        .await
        .into_response();
        assert_eq!(del_unauth.status(), StatusCode::UNAUTHORIZED);

        let del_backdoor = delete_load_collection(
            State(state.clone()),
            admin_auth.clone(),
            Path(created_rec.id.clone()),
            HeaderMap::new(),
            Bytes::from_static(br#"{"password":"admin"}"#),
        )
        .await
        .into_response();
        assert_eq!(del_backdoor.status(), StatusCode::UNAUTHORIZED);

        let del_ok = delete_load_collection(
            State(state.clone()),
            admin_auth,
            Path(created_rec.id.clone()),
            HeaderMap::new(),
            ok_pw_body,
        )
        .await
        .into_response();
        assert_eq!(del_ok.status(), StatusCode::OK);

        // 5. Verify store file persisted cleanly and reloads
        let mut reloaded = seed_data();
        load_load_collections_store(&mut reloaded, &temp_store);
        assert!(!reloaded.load_collections.iter().any(|r| r.id == created_rec.id));
        let _ = std::fs::remove_file(&temp_store);
    }

    #[tokio::test]
    async fn deliverables_crud_recurrence_split_and_store_persistence() {
        let temp_store = std::env::temp_dir().join(format!(
            "sbu_deliverables_test_{}.json",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&temp_store);

        let mut initial = seed_data();
        load_deliverables_store(&mut initial, &temp_store);
        let state = Arc::new(RwLock::new(initial));

        let mut actor_auth = auth_for(&state, "engr.delacruz");

        // 0. View-Only user can GET deliverables, but POST/PUT/PATCH/DELETE return 403 Forbidden
        let view_list_resp = list_deliverables(State(state.clone()), actor_auth.clone())
            .await
            .into_response();
        assert_eq!(view_list_resp.status(), StatusCode::OK);

        let payload = DeliverablePayload {
            title: "Weekly Field Audit Report".to_string(),
            category: "Report Deadline".to_string(),
            color: "#e11d48".to_string(),
            start_date: "2026-11-17".to_string(),
            end_date: "2026-11-17".to_string(),
            is_all_day: false,
            start_time: "09:00".to_string(),
            end_time: "10:30".to_string(),
            location: "SBU Main Office".to_string(),
            assigned_to: "Engr. Jerry Dela Cruz".to_string(),
            status: "Pending".to_string(),
            reminder: "1d".to_string(),
            description: "Submit weekly field audit summary.".to_string(),
            recurrence: RecurrenceRule {
                frequency: "weekly".to_string(),
                interval: 1,
                days_of_week: vec![2], // Tuesday
                end_type: "after_count".to_string(),
                end_date: None,
                count: Some(5),
            },
            edit_scope: None,
            occurrence_date: None,
        };

        let forbidden_create = create_deliverable(State(state.clone()), actor_auth.clone(), Json(payload.clone()))
            .await
            .into_response();
        assert_eq!(forbidden_create.status(), StatusCode::FORBIDDEN);

        let forbidden_put = update_deliverable(
            State(state.clone()),
            actor_auth.clone(),
            Path("SBU-DEL-2026-0001".to_string()),
            Json(payload.clone()),
        )
        .await
        .into_response();
        assert_eq!(forbidden_put.status(), StatusCode::FORBIDDEN);

        let forbidden_patch = update_deliverable_status(
            State(state.clone()),
            actor_auth.clone(),
            Path("SBU-DEL-2026-0001".to_string()),
            Json(UpdateDeliverableStatusPayload {
                status: "Completed".to_string(),
                occurrence_date: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(forbidden_patch.status(), StatusCode::FORBIDDEN);

        let forbidden_del = delete_deliverable(
            State(state.clone()),
            actor_auth.clone(),
            Path("SBU-DEL-2026-0001".to_string()),
            Query(DeleteDeliverableQuery::default()),
        )
        .await
        .into_response();
        assert_eq!(forbidden_del.status(), StatusCode::FORBIDDEN);

        // Grant general-calendar-edit to engr.delacruz
        {
            let mut guard = state.write().unwrap();
            let u = guard
                .personnel_accounts
                .iter_mut()
                .find(|p| p.username == "engr.delacruz")
                .unwrap();
            u.allowed_subtabs.push("general-calendar-edit".to_string());
        }
        actor_auth = auth_for(&state, "engr.delacruz");

        // 1. Create recurring deliverable
        let create_resp = create_deliverable(State(state.clone()), actor_auth.clone(), Json(payload.clone()))
            .await
            .into_response();
        assert_eq!(create_resp.status(), StatusCode::CREATED);
        let created: DeliverableEvent = json_body(create_resp).await;
        assert!(created.id.starts_with("SBU-DEL-"));
        assert!(created.id.ends_with("-0001"));
        assert_eq!(created.created_by, "Engr. Jerry Dela Cruz");

        // 2. Patch single occurrence completion
        let patch_resp = update_deliverable_status(
            State(state.clone()),
            actor_auth.clone(),
            Path(created.id.clone()),
            Json(UpdateDeliverableStatusPayload {
                status: "Completed".to_string(),
                occurrence_date: Some("2026-11-24".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(patch_resp.status(), StatusCode::OK);
        let patched: DeliverableEvent = json_body(patch_resp).await;
        assert_eq!(patched.status, "Pending");
        assert!(patched.completed_dates.contains(&"2026-11-24".to_string()));

        // 3. Edit single occurrence -> splits into excluded_date + standalone event
        let mut split_payload = payload.clone();
        split_payload.title = "Rescheduled Field Audit".to_string();
        split_payload.start_date = "2026-12-02".to_string();
        split_payload.end_date = "2026-12-02".to_string();
        split_payload.edit_scope = Some("single".to_string());
        split_payload.occurrence_date = Some("2026-12-01".to_string());

        let split_resp = update_deliverable(
            State(state.clone()),
            actor_auth.clone(),
            Path(created.id.clone()),
            Json(split_payload),
        )
        .await
        .into_response();
        assert_eq!(split_resp.status(), StatusCode::OK);
        let standalone: DeliverableEvent = json_body(split_resp).await;
        assert_ne!(standalone.id, created.id);
        assert_eq!(standalone.recurrence.frequency, "none");

        // Parent should now have 2026-12-01 in excluded_dates
        {
            let guard = state.read().unwrap();
            let parent = guard.deliverables.iter().find(|d| d.id == created.id).unwrap();
            assert!(parent.excluded_dates.contains(&"2026-12-01".to_string()));
        }

        // 4. Delete single occurrence vs series
        let del_single_resp = delete_deliverable(
            State(state.clone()),
            actor_auth.clone(),
            Path(created.id.clone()),
            Query(DeleteDeliverableQuery {
                scope: Some("single".to_string()),
                date: Some("2026-12-08".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(del_single_resp.status(), StatusCode::OK);

        // Reload from disk and verify persistence
        let mut reloaded = seed_data();
        load_deliverables_store(&mut reloaded, &temp_store);
        assert_eq!(reloaded.deliverables.len(), 2);
        let reloaded_parent = reloaded.deliverables.iter().find(|d| d.id == created.id).unwrap();
        assert!(reloaded_parent.excluded_dates.contains(&"2026-12-01".to_string()));
        assert!(reloaded_parent.excluded_dates.contains(&"2026-12-08".to_string()));

        // Delete series
        let del_series_resp = delete_deliverable(
            State(state.clone()),
            actor_auth,
            Path(created.id.clone()),
            Query(DeleteDeliverableQuery {
                scope: Some("series".to_string()),
                date: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(del_series_resp.status(), StatusCode::OK);

        let _ = std::fs::remove_file(&temp_store);
    }

    #[tokio::test]
    async fn account_status_import_manual_override_rbac_and_persistence() {
        let temp_store = std::env::temp_dir().join(format!(
            "sbu_account_status_test_{}.json",
            chrono::Local::now().timestamp_nanos_opt().unwrap_or(0)
        ));

        let mut initial = seed_data();
        let test_hash = auth::hash_password("pass1234").unwrap();
        initial.personnel_accounts.push(PersonnelAccount {
            id: "PERS-VIEW-TAG".to_string(),
            name: "View Tag User".to_string(),
            username: "view.tag".to_string(),
            password: test_hash.clone(),
            personnel_type: "Viewer".to_string(),
            contact: "0900".to_string(),
            allowed_subtabs: vec!["tech-tagging".to_string()],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-11-18".to_string(),
        });
        initial.personnel_accounts.push(PersonnelAccount {
            id: "PERS-EDIT-TAG".to_string(),
            name: "Edit Tag User".to_string(),
            username: "edit.tag".to_string(),
            password: test_hash,
            personnel_type: "Tagging Officer".to_string(),
            contact: "0901".to_string(),
            allowed_subtabs: vec!["tech-tagging".to_string(), "tech-tagging-edit".to_string()],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-11-18".to_string(),
        });
        load_account_status_store(&mut initial, &temp_store);
        let state = Arc::new(RwLock::new(initial));

        let no_access_auth = auth_for(&state, "menba.lead");
        let view_auth = auth_for(&state, "view.tag");
        let edit_auth = auth_for(&state, "edit.tag");

        // 1. RBAC checks
        let denied = get_account_status(
            State(state.clone()),
            no_access_auth,
            Query(AccountStatusQuery::default()),
        )
        .await
        .into_response();
        assert_eq!(denied.status(), StatusCode::FORBIDDEN);

        let view_ok = get_account_status(
            State(state.clone()),
            view_auth.clone(),
            Query(AccountStatusQuery::default()),
        )
        .await
        .into_response();
        assert_eq!(view_ok.status(), StatusCode::OK);

        // 2. Import batch into 2026-10 and 2026-11
        let bytes = excel_parser::tests::build_sample_account_status_xlsx();
        let parsed = excel_parser::parse_account_status_workbook(&bytes, "vw_account_status.xlsx")
            .expect("parse sample xlsx");

        let denied_import = import_account_status(
            State(state.clone()),
            view_auth.clone(),
            Json(AccountStatusImportPayload {
                period: Some("2026-10".to_string()),
                records: parsed.rows.clone(),
                preserve_manual_overrides: true,
                uploaded_by: None,
                file_name: Some("oct_status.xlsx".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(denied_import.status(), StatusCode::FORBIDDEN);

        let oct_import = import_account_status(
            State(state.clone()),
            edit_auth.clone(),
            Json(AccountStatusImportPayload {
                period: Some("2026-10".to_string()),
                records: parsed.rows.clone(),
                preserve_manual_overrides: true,
                uploaded_by: None,
                file_name: Some("oct_status.xlsx".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(oct_import.status(), StatusCode::OK);

        let nov_import = import_account_status(
            State(state.clone()),
            edit_auth.clone(),
            Json(AccountStatusImportPayload {
                period: Some("2026-11".to_string()),
                records: parsed.rows.clone(),
                preserve_manual_overrides: true,
                uploaded_by: None,
                file_name: Some("nov_status.xlsx".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(nov_import.status(), StatusCode::OK);

        // 3. Manual PATCH override on 0204FBB1 in 2026-11 only (2026-10 stays DORMANT)
        let denied_patch = update_account_status(
            State(state.clone()),
            view_auth.clone(),
            Path(("2026-11".to_string(), "0204FBB1".to_string())),
            Json(UpdateAccountStatusPayload {
                account_status: "ACTIVE".to_string(),
                tag_remarks: Some("Verified active in field".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(denied_patch.status(), StatusCode::FORBIDDEN);

        let patch_ok = update_account_status(
            State(state.clone()),
            edit_auth.clone(),
            Path(("2026-11".to_string(), "0204FBB1".to_string())),
            Json(UpdateAccountStatusPayload {
                account_status: "ACTIVE".to_string(),
                tag_remarks: Some("Verified active in field".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(patch_ok.status(), StatusCode::OK);

        {
            let guard = state.read().unwrap();
            let oct_rec = guard
                .account_status_snapshots
                .get("2026-10")
                .unwrap()
                .records
                .iter()
                .find(|r| r.user_code == "0204FBB1")
                .unwrap();
            assert_eq!(oct_rec.account_status, "DORMANT");
            assert!(!oct_rec.is_manual_override);
        }

        // 4. GET /api/account-status?period=2026-11 returns sorted periods, snapshot, and 2026-10 previousSnapshot
        let get_nov_resp = get_account_status(
            State(state.clone()),
            view_auth,
            Query(AccountStatusQuery {
                period: Some("2026-11".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(get_nov_resp.status(), StatusCode::OK);
        let parsed_get: AccountStatusListResponse = json_body(get_nov_resp).await;
        assert_eq!(parsed_get.periods, vec!["2026-10".to_string(), "2026-11".to_string()]);
        assert_eq!(parsed_get.selected_period.as_deref(), Some("2026-11"));
        assert_eq!(
            parsed_get.previous_snapshot.as_ref().map(|s| s.period.as_str()),
            Some("2026-10")
        );

        // 5. Re-import 2026-11 with preserve_manual_overrides = true keeps ACTIVE + remarks on 0204FBB1 and preserves 2026-10
        let reimport_preserve = import_account_status(
            State(state.clone()),
            edit_auth.clone(),
            Json(AccountStatusImportPayload {
                period: Some("2026-11".to_string()),
                records: parsed.rows.clone(),
                preserve_manual_overrides: true,
                uploaded_by: None,
                file_name: Some("nov_status_v2.xlsx".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(reimport_preserve.status(), StatusCode::OK);

        // 6. Reload from disk and verify multi-period snapshot persistence
        let mut reloaded = seed_data();
        load_account_status_store(&mut reloaded, &temp_store);
        assert_eq!(reloaded.account_status_snapshots.len(), 2);
        let nov_snap = reloaded.account_status_snapshots.get("2026-11").unwrap();
        assert_eq!(nov_snap.uploaded_by.as_deref(), Some("Edit Tag User"));
        assert_eq!(nov_snap.file_name.as_deref(), Some("nov_status_v2.xlsx"));
        let reloaded_rec = nov_snap
            .records
            .iter()
            .find(|r| r.user_code == "0204FBB1")
            .unwrap();
        assert_eq!(reloaded_rec.account_status, "ACTIVE");
        assert!(reloaded_rec.is_manual_override);

        // 7. Re-import with preserve_manual_overrides = false resets 0204FBB1 to DORMANT
        let reimport_overwrite = import_account_status(
            State(state.clone()),
            edit_auth,
            Json(AccountStatusImportPayload {
                period: Some("2026-11".to_string()),
                records: parsed.rows,
                preserve_manual_overrides: false,
                uploaded_by: None,
                file_name: Some("nov_status_v3.xlsx".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(reimport_overwrite.status(), StatusCode::OK);
        {
            let guard = state.read().unwrap();
            let rec = guard
                .account_status_snapshots
                .get("2026-11")
                .unwrap()
                .records
                .iter()
                .find(|r| r.user_code == "0204FBB1")
                .unwrap();
            assert_eq!(rec.account_status, "DORMANT");
            assert!(!rec.is_manual_override);
            assert_eq!(rec.tag_remarks, None);
        }

        // 8. Verify automatic migration of legacy flat JSON into "2026-11"
        let legacy_path = std::env::temp_dir().join(format!(
            "sbu_account_status_legacy_{}.json",
            chrono::Local::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let legacy_json = serde_json::json!({
            "records": [
                {
                    "UserCode": "0204FBB0",
                    "UserName": "Legacy Consumer",
                    "ADDRESS": "Digos City",
                    "AccountStatus": "ACTIVE",
                    "isManualOverride": false
                }
            ],
            "lastUploadedAt": "2026-11-18T09:00:00+08:00",
            "uploadedBy": "DASURECO SBU Administrator",
            "lastFilename": "vw_account_status.xlsx"
        });
        std::fs::write(&legacy_path, serde_json::to_string_pretty(&legacy_json).unwrap()).unwrap();
        let mut migrated = seed_data();
        load_account_status_store(&mut migrated, &legacy_path);
        assert_eq!(migrated.account_status_snapshots.len(), 1);
        let migrated_nov = migrated.account_status_snapshots.get("2026-11").unwrap();
        assert_eq!(migrated_nov.records.len(), 1);
        assert_eq!(migrated_nov.file_name.as_deref(), Some("vw_account_status.xlsx"));

        let _ = std::fs::remove_file(&temp_store);
        let _ = std::fs::remove_file(&legacy_path);
    }

    #[test]
    fn technical_summary_aggregates_memos_coverage_hotspots_travels_and_mom() {
        let mut app = seed_data();
        let today = chrono::NaiveDate::from_ymd_opt(2026, 11, 18).unwrap();

        // 1. Seed service memos across teams, statuses, and findings
        app.service_memos = vec![
            ServiceMemo {
                id: "m1".to_string(),
                memo_number: "SM-00001".to_string(),
                memo_type: "dasureco".to_string(),
                title: "Inverter outage".to_string(),
                incident_description: "No output".to_string(),
                assigned_personnel: vec!["Reynaldo Santos".to_string()],
                project_batch: "Window 1".to_string(),
                barangays: vec!["Goma, Digos".to_string()],
                nature_of_request: vec!["No Power".to_string()],
                priority: "high".to_string(),
                units_for_inspection: 2,
                date_created: "2026-11-12".to_string(), // 6d pending
                date_attended: None,
                status: "unattended".to_string(),
                findings_operational: 0,
                findings_tampered: 0,
                findings_battery_replacement: 0,
                findings_unit_replacement: 0,
                findings_fire_damaged: 0,
                findings_other: 0,
                findings_notes: None,
                contractor_fee: None,
                contractor_receipt_no: None,
                is_paid: None,
                proof_photos: Vec::new(),
                unit_findings: Vec::new(),
            },
            ServiceMemo {
                id: "m2".to_string(),
                memo_number: "SM-00002".to_string(),
                memo_type: "menba".to_string(),
                title: "Battery & fire inspection".to_string(),
                incident_description: "Inspection".to_string(),
                assigned_personnel: vec!["Eduardo Morales".to_string()],
                project_batch: "Window 2 - Yamog".to_string(),
                barangays: vec!["Asbang, Matanao".to_string()],
                nature_of_request: vec!["Battery".to_string()],
                priority: "critical".to_string(),
                units_for_inspection: 3,
                date_created: "2026-11-15".to_string(),
                date_attended: Some("2026-11-17".to_string()),
                status: "paid".to_string(),
                findings_operational: 0,
                findings_tampered: 0,
                findings_battery_replacement: 0,
                findings_unit_replacement: 0,
                findings_fire_damaged: 0,
                findings_other: 0,
                findings_notes: None,
                contractor_fee: Some(3500.0),
                contractor_receipt_no: Some("OR-101".to_string()),
                is_paid: Some(true),
                proof_photos: Vec::new(),
                unit_findings: vec![
                    UnitFinding {
                        id: "u1".to_string(),
                        finding_category: "operational".to_string(),
                        owner_name: "Owner A".to_string(),
                        item_inspected: "System Unit".to_string(),
                        item_other_specify: None,
                        serial_number: "SN-1".to_string(),
                        location: "Asbang, Matanao".to_string(),
                        proof_photos: Vec::new(),
                        remarks: "OK".to_string(),
                        recorded_by: None,
                        recorded_at: "2026-11-17".to_string(),
                        inspection_date: Some("2026-11-17".to_string()),
                    },
                    UnitFinding {
                        id: "u2".to_string(),
                        finding_category: "battery_replacement".to_string(),
                        owner_name: "Owner B".to_string(),
                        item_inspected: "Battery".to_string(),
                        item_other_specify: None,
                        serial_number: "SN-2".to_string(),
                        location: "Asbang, Matanao".to_string(),
                        proof_photos: Vec::new(),
                        remarks: "Replace battery".to_string(),
                        recorded_by: None,
                        recorded_at: "2026-11-17".to_string(),
                        inspection_date: Some("2026-11-17".to_string()),
                    },
                    UnitFinding {
                        id: "u3".to_string(),
                        finding_category: "fire_damaged".to_string(),
                        owner_name: "Owner C".to_string(),
                        item_inspected: "PV Panel".to_string(),
                        item_other_specify: None,
                        serial_number: "SN-3".to_string(),
                        location: "Asbang, Matanao".to_string(),
                        proof_photos: Vec::new(),
                        remarks: "Fire".to_string(),
                        recorded_by: None,
                        recorded_at: "2026-11-17".to_string(),
                        inspection_date: Some("2026-11-17".to_string()),
                    },
                ],
            },
            ServiceMemo {
                id: "m3".to_string(),
                memo_number: "SM-00003".to_string(),
                memo_type: "menba".to_string(),
                title: "Pending contractor ticket".to_string(),
                incident_description: "Tampered seal".to_string(),
                assigned_personnel: vec!["Eduardo Morales".to_string()],
                project_batch: "NEA-PVM".to_string(),
                barangays: vec!["Demoloc, Malita".to_string()],
                nature_of_request: vec!["Tampered".to_string()],
                priority: "medium".to_string(),
                units_for_inspection: 1,
                date_created: "2026-11-17".to_string(), // 1d pending
                date_attended: None,
                status: "unattended".to_string(),
                findings_operational: 0,
                findings_tampered: 0,
                findings_battery_replacement: 0,
                findings_unit_replacement: 0,
                findings_fire_damaged: 0,
                findings_other: 0,
                findings_notes: None,
                contractor_fee: None,
                contractor_receipt_no: None,
                is_paid: None,
                proof_photos: Vec::new(),
                unit_findings: Vec::new(),
            },
        ];

        // 2. Seed barangay visit in Q4 2026 (should count Goma, Digos as visited in Q4)
        app.barangay_visits = vec![
            BarangayVisit {
                id: "BV-1".to_string(),
                barangay: "Goma, Digos".to_string(),
                municipality: "Digos City".to_string(),
                visit_date: "2026-11-10".to_string(),
                remarks: "Visited".to_string(),
                encoded_by: "Admin".to_string(),
                created_at: "2026-11-10 08:00".to_string(),
            },
            BarangayVisit {
                id: "BV-2".to_string(),
                barangay: "Demoloc, Malita".to_string(),
                municipality: "Malita".to_string(),
                visit_date: "2026-08-15".to_string(), // Q3, NOT Q4
                remarks: "Old Q3 visit".to_string(),
                encoded_by: "Admin".to_string(),
                created_at: "2026-08-15 08:00".to_string(),
            },
        ];

        // 3. Account status snapshots (2026-10 vs 2026-11) testing address matching rules
        let make_rec = |code: &str, addr: &str, status: &str| AccountStatusRecord {
            user_code: code.to_string(),
            user_name: Some(code.to_string()),
            address: Some(addr.to_string()),
            account_status: status.to_string(),
            last_payment_date: None,
            expiration_date: None,
            total_load_days: None,
            payment_count: None,
            days_since_last_payment: None,
            is_manual_override: false,
            tag_remarks: None,
            tagged_by: None,
            tagged_at: None,
            sheet_status: None,
            updated_at: None,
        };
        app.account_status_snapshots.insert(
            "2026-10".to_string(),
            AccountStatusSnapshot {
                period: "2026-10".to_string(),
                file_name: Some("oct.xlsx".to_string()),
                uploaded_at: None,
                uploaded_by: None,
                records: vec![
                    make_rec("A1", "SITIO GUISOK, DEMOLOC, MALITA, DAV. OCC.", "DORMANT"),
                    make_rec("A2", "SITIO BITO, BUHANGIN, MALITA, DAV. OCC.", "ACTIVE"),
                ],
            },
        );
        app.account_status_snapshots.insert(
            "2026-11".to_string(),
            AccountStatusSnapshot {
                period: "2026-11".to_string(),
                file_name: Some("nov.xlsx".to_string()),
                uploaded_at: None,
                uploaded_by: None,
                records: vec![
                    make_rec("A1", "SITIO GUISOK, DEMOLOC, MALITA, DAV. OCC.", "DORMANT"),
                    make_rec("A2", "SITIO BITO, BUHANGIN, MALITA, DAV. OCC.", "DORMANT"),
                    make_rec("A3", "PUROK 7, BRGY. ALEGRE MATANAO", "DORMANT"),
                    make_rec("A4", "GOMA, DIGOS CITY", "EXPIRED"),
                ],
            },
        );

        let summary = build_technical_summary(&app, today);

        // Memo checks
        assert_eq!(summary.memo_summary.unattended, 2);
        assert_eq!(summary.memo_summary.paid, 1);
        assert_eq!(summary.memo_summary.dasureco.unattended, 1);
        assert_eq!(summary.memo_summary.menba.unattended, 1);
        assert_eq!(summary.memo_summary.menba.paid, 1);
        assert_eq!(summary.memo_summary.oldest_unattended_days, Some(6));
        assert_eq!(summary.memo_summary.overdue_memos[0].memo_number, "SM-00001");
        assert_eq!(summary.memo_summary.findings.operational, 1);
        assert_eq!(summary.memo_summary.findings.replacement, 1);
        assert_eq!(summary.memo_summary.findings.fire_damaged, 1);

        // Account snapshot & MoM delta checks (3 DORMANT in Nov vs 1 DORMANT in Oct = +2)
        assert_eq!(summary.account_snapshot.dormant, 3);
        assert_eq!(summary.account_snapshot.expired, 1);
        assert_eq!(summary.account_snapshot.dormant_mom_delta, Some(2));

        // Barangay coverage & cross-reference checks
        assert_eq!(summary.barangay_coverage.current_year, 2026);
        assert_eq!(summary.barangay_coverage.current_quarter, "Q4");
        assert_eq!(summary.barangay_coverage.visited_this_quarter, 1);

        let buhangin = summary
            .barangay_coverage
            .unvisited_barangays
            .iter()
            .find(|b| b.barangay == "Buhangin, Malita")
            .unwrap();
        assert_eq!(buhangin.dormant_count, 1);

        let bito = summary
            .barangay_coverage
            .unvisited_barangays
            .iter()
            .find(|b| b.barangay == "Bito, Malita")
            .unwrap();
        assert_eq!(bito.dormant_count, 0, "SITIO BITO should resolve to Buhangin, not Bito");

        let alegre = summary
            .barangay_coverage
            .unvisited_barangays
            .iter()
            .find(|b| b.barangay == "Alegre, Matanao")
            .unwrap();
        assert_eq!(alegre.dormant_count, 1, "Omitted comma fallback should match Alegre, Matanao");

        let demoloc = summary
            .barangay_coverage
            .unvisited_barangays
            .iter()
            .find(|b| b.barangay == "Demoloc, Malita")
            .unwrap();
        assert_eq!(demoloc.dormant_count, 1);
        assert_eq!(demoloc.last_visited_date.as_deref(), Some("2026-08-15"));

        // Field travel window check (2026-11-18 -> window_end 2026-11-25)
        // Seed travels: 0001 (11-16..11-18 active), 0002 (11-19..11-20 upcoming), 0003 (11-17..11-19 active)
        // 0004 (11-12..11-13) and 0005 (11-08..11-09) are past and excluded
        assert_eq!(summary.field_travels.active_count, 2);
        assert_eq!(summary.field_travels.upcoming_count, 1);
        assert_eq!(summary.field_travels.schedules.len(), 3);

        // Unit movements check
        assert!(summary.unit_movements.total_count >= 1);
        assert_eq!(
            summary.unit_movements.recent_pending.len(),
            summary.unit_movements.pending_count as usize
        );
    }

    #[tokio::test]
    async fn delete_account_status_snapshot_preserves_other_months_and_persists() {
        let temp_store = std::env::temp_dir().join(format!(
            "sbu_account_status_delete_test_{}.json",
            chrono::Local::now().timestamp_nanos_opt().unwrap_or(0)
        ));

        let mut initial = seed_data();
        let test_hash = auth::hash_password("pass1234").unwrap();
        initial.personnel_accounts.push(PersonnelAccount {
            id: "PERS-VIEW-DEL".to_string(),
            name: "View Only Tag".to_string(),
            username: "view.del".to_string(),
            password: test_hash.clone(),
            personnel_type: "Viewer".to_string(),
            contact: "0900".to_string(),
            allowed_subtabs: vec!["tech-tagging".to_string()],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-11-18".to_string(),
        });
        initial.personnel_accounts.push(PersonnelAccount {
            id: "PERS-EDIT-DEL".to_string(),
            name: "Edit Tag".to_string(),
            username: "edit.del".to_string(),
            password: test_hash,
            personnel_type: "Officer".to_string(),
            contact: "0901".to_string(),
            allowed_subtabs: vec!["tech-tagging".to_string(), "tech-tagging-edit".to_string()],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            has_password: true,
            created_at: "2026-11-18".to_string(),
        });
        load_account_status_store(&mut initial, &temp_store);
        let state = Arc::new(RwLock::new(initial));

        let view_auth = auth_for(&state, "view.del");
        let edit_auth = auth_for(&state, "edit.del");
        let admin_auth = auth_for(&state, "admin");

        let bytes = excel_parser::tests::build_sample_account_status_xlsx();
        let parsed = excel_parser::parse_account_status_workbook(&bytes, "vw_account_status.xlsx")
            .expect("parse sample xlsx");

        for (period, fname) in [("2026-10", "oct.xlsx"), ("2026-11", "nov.xlsx")] {
            let resp = import_account_status(
                State(state.clone()),
                edit_auth.clone(),
                Json(AccountStatusImportPayload {
                    period: Some(period.to_string()),
                    records: parsed.rows.clone(),
                    preserve_manual_overrides: true,
                    uploaded_by: None,
                    file_name: Some(fname.to_string()),
                }),
            )
            .await
            .into_response();
            assert_eq!(resp.status(), StatusCode::OK);
        }

        // View-only actor and non-admin editor are denied permanent deletion (403 FORBIDDEN)
        let denied_rbac = delete_account_status_snapshot(
            State(state.clone()),
            view_auth,
            Path("2026-10".to_string()),
            admin_pw_headers("admin123"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(denied_rbac.status(), StatusCode::FORBIDDEN);

        let denied_non_admin = delete_account_status_snapshot(
            State(state.clone()),
            edit_auth,
            Path("2026-10".to_string()),
            admin_pw_headers("admin123"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(denied_non_admin.status(), StatusCode::FORBIDDEN);

        // Wrong admin password and old hardcoded "admin" backdoor are rejected (401 UNAUTHORIZED)
        let denied_pw = delete_account_status_snapshot(
            State(state.clone()),
            admin_auth.clone(),
            Path("2026-10".to_string()),
            admin_pw_headers("wrongpass"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(denied_pw.status(), StatusCode::UNAUTHORIZED);

        let denied_backdoor = delete_account_status_snapshot(
            State(state.clone()),
            admin_auth.clone(),
            Path("2026-10".to_string()),
            admin_pw_headers("admin"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(denied_backdoor.status(), StatusCode::UNAUTHORIZED);

        // Authorized delete of 2026-10 preserves 2026-11
        let ok_del = delete_account_status_snapshot(
            State(state.clone()),
            admin_auth,
            Path("2026-10".to_string()),
            admin_pw_headers("admin123"),
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(ok_del.status(), StatusCode::OK);

        let parsed_del: AccountStatusDeleteResponse = json_body(ok_del).await;
        assert_eq!(parsed_del.deleted_period, "2026-10");
        assert_eq!(parsed_del.periods, vec!["2026-11".to_string()]);
        assert_eq!(parsed_del.snapshots_summary.len(), 1);
        assert_eq!(parsed_del.snapshots_summary[0].period, "2026-11");

        // Reload from disk and verify atomic persistence
        let mut reloaded = seed_data();
        load_account_status_store(&mut reloaded, &temp_store);
        assert_eq!(reloaded.account_status_snapshots.len(), 1);
        assert!(reloaded.account_status_snapshots.get("2026-10").is_none());
        assert!(reloaded.account_status_snapshots.get("2026-11").is_some());

        let _ = std::fs::remove_file(&temp_store);
    }

    #[tokio::test]
    async fn session_token_roundtrip_tamper_expiry_and_extractor() {
        let state = Arc::new(RwLock::new(seed_data()));
        let valid_token = auth::issue_session_token("PERS-002", "engr.delacruz");

        // 1. Valid Bearer token resolves AuthenticatedUser
        let req = Request::builder()
            .uri("/api/auth/me")
            .header("authorization", format!("Bearer {}", valid_token))
            .body(())
            .unwrap();
        let (mut parts, _) = req.into_parts();
        let extracted = AuthenticatedUser::from_request_parts(&mut parts, &state)
            .await
            .expect("Valid Bearer token should authenticate");
        assert_eq!(extracted.0.id, "PERS-002");
        assert_eq!(extracted.0.username, "engr.delacruz");

        // 2. Tampered signature is rejected with 401
        let mut tampered = valid_token.clone();
        let replacement_char = if tampered.ends_with('a') { 'b' } else { 'a' };
        tampered.pop();
        tampered.push(replacement_char);
        let req_tampered = Request::builder()
            .uri("/api/auth/me")
            .header("authorization", format!("Bearer {}", tampered))
            .body(())
            .unwrap();
        let (mut parts_tampered, _) = req_tampered.into_parts();
        let err_tampered = AuthenticatedUser::from_request_parts(&mut parts_tampered, &state)
            .await
            .unwrap_err();
        assert_eq!(err_tampered.0, StatusCode::UNAUTHORIZED);

        // 3. Expired token is rejected with 401
        let expired_token = auth::issue_session_token_with_exp(
            "PERS-002",
            "engr.delacruz",
            chrono::Utc::now().timestamp() - 60,
        );
        let req_expired = Request::builder()
            .uri("/api/auth/me")
            .header("authorization", format!("Bearer {}", expired_token))
            .body(())
            .unwrap();
        let (mut parts_expired, _) = req_expired.into_parts();
        let err_expired = AuthenticatedUser::from_request_parts(&mut parts_expired, &state)
            .await
            .unwrap_err();
        assert_eq!(err_expired.0, StatusCode::UNAUTHORIZED);

        // 4. Legacy static token sess-dasureco-* is rejected with 401
        let req_legacy = Request::builder()
            .uri("/api/auth/me")
            .header("authorization", "Bearer sess-dasureco-PERS-001")
            .body(())
            .unwrap();
        let (mut parts_legacy, _) = req_legacy.into_parts();
        let err_legacy = AuthenticatedUser::from_request_parts(&mut parts_legacy, &state)
            .await
            .unwrap_err();
        assert_eq!(err_legacy.0, StatusCode::UNAUTHORIZED);

        // 5. X-Actor-Username alone (without Bearer token) is rejected with 401
        let req_spoof = Request::builder()
            .uri("/api/auth/me")
            .header("x-actor-username", "admin")
            .body(())
            .unwrap();
        let (mut parts_spoof, _) = req_spoof.into_parts();
        let err_spoof = AuthenticatedUser::from_request_parts(&mut parts_spoof, &state)
            .await
            .unwrap_err();
        assert_eq!(err_spoof.0, StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn personnel_password_never_serialized_and_persists_hashed() {
        let temp_store = std::env::temp_dir().join(format!(
            "sbu_personnel_security_test_{}.json",
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(1)
        ));
        let _ = std::fs::remove_file(&temp_store);

        let mut initial = seed_data();
        initial.personnel_store_path = Some(temp_store.clone());
        let state = Arc::new(RwLock::new(initial));

        // 1. JSON serialization of PersonnelAccount & login response never exposes passwords or hashes
        {
            let guard = state.read().unwrap();
            let serialized = serde_json::to_string(&guard.personnel_accounts).unwrap();
            assert!(!serialized.contains("\"password\""));
            assert!(!serialized.contains("admin123"));
            assert!(!serialized.contains("$argon2"));
        }

        let login_ok = login(
            State(state.clone()),
            HeaderMap::new(),
            Json(LoginPayload {
                username: "admin".to_string(),
                password: "admin123".to_string(),
            }),
        )
        .await
        .expect("Seed admin should authenticate with admin123");
        let login_json = serde_json::to_string(&login_ok.0).unwrap();
        assert!(!login_json.contains("\"password\""));
        assert!(!login_json.contains("admin123"));
        assert!(!login_json.contains("$argon2"));
        assert!(login_json.contains("\"has_password\":true"));

        // 2. Persisted store writes Argon2id hashes to disk and reloads cleanly
        {
            let guard = state.read().unwrap();
            persist_personnel_store(&guard);
        }
        let disk_raw = std::fs::read_to_string(&temp_store).unwrap();
        assert!(disk_raw.contains("$argon2"));
        assert!(!disk_raw.contains("admin123"));

        let mut reloaded = seed_data();
        load_personnel_store(&mut reloaded, &temp_store).unwrap();
        let reloaded_admin = reloaded
            .personnel_accounts
            .iter()
            .find(|u| u.username == "admin")
            .unwrap();
        assert!(auth::verify_password_hash("admin123", &reloaded_admin.password));

        // 3. Legacy plaintext record on disk is auto-upgraded to Argon2id on load
        let legacy_snapshot = PersonnelStoreSnapshot {
            personnel_accounts: vec![StoredPersonnelRecord {
                id: "PERS-900".to_string(),
                name: "Legacy Account".to_string(),
                username: "legacy.user".to_string(),
                password_hash: "legacyPlain123".to_string(),
                personnel_type: "Field Technician".to_string(),
                contact: "09123456789".to_string(),
                allowed_subtabs: vec!["overview".to_string()],
                is_admin: false,
                is_secretary: false,
                is_active: true,
                created_at: "2026-01-01".to_string(),
            }],
        };
        std::fs::write(
            &temp_store,
            serde_json::to_string_pretty(&legacy_snapshot).unwrap(),
        )
        .unwrap();

        let mut migrated = seed_data();
        load_personnel_store(&mut migrated, &temp_store).unwrap();
        let legacy_loaded = migrated
            .personnel_accounts
            .iter()
            .find(|u| u.username == "legacy.user")
            .unwrap();
        assert!(auth::is_argon2_hash(&legacy_loaded.password));
        assert!(auth::verify_password_hash("legacyPlain123", &legacy_loaded.password));

        let preserved_disk = std::fs::read_to_string(&temp_store).unwrap();
        assert_eq!(preserved_disk, serde_json::to_string_pretty(&legacy_snapshot).unwrap());

        let _ = std::fs::remove_file(&temp_store);
    }

    #[tokio::test]
    async fn menba_lead_memo_scoping_blocks_unassigned_memos() {
        let mut initial = seed_data();
        let mk_memo = |id: &str, num: &str, assignee: &str| ServiceMemo {
            id: id.to_string(),
            memo_number: num.to_string(),
            memo_type: "menba".to_string(),
            title: format!("Ticket {}", id),
            incident_description: "Check unit".to_string(),
            assigned_personnel: vec![assignee.to_string()],
            project_batch: "Window 1".to_string(),
            barangays: vec!["Asbang, Matanao".to_string()],
            nature_of_request: vec!["Maintenance".to_string()],
            priority: "medium".to_string(),
            units_for_inspection: 1,
            date_created: "2026-11-18".to_string(),
            date_attended: None,
            status: "unattended".to_string(),
            findings_operational: 0,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: None,
            contractor_fee: None,
            contractor_receipt_no: None,
            is_paid: None,
            proof_photos: Vec::new(),
            unit_findings: Vec::new(),
        };
        initial.service_memos = vec![
            mk_memo("SM-OWN", "SM-2026-201", "Eduardo Morales"),
            mk_memo("SM-OTHER", "SM-2026-202", "Engr. Jerry Dela Cruz"),
        ];

        let state = Arc::new(RwLock::new(initial));
        let menba_auth = auth_for(&state, "menba.lead");

        // 1. Listing memos returns only SM-OWN
        let list_resp = list_service_memos(
            State(state.clone()),
            menba_auth.clone(),
            Query(MemoFilterParams { assigned_to: None }),
        )
        .await
        .into_response();
        assert_eq!(list_resp.status(), StatusCode::OK);
        let visible: Vec<ServiceMemo> = json_body(list_resp).await;
        assert_eq!(visible.len(), 1);
        assert_eq!(visible[0].id, "SM-OWN");

        // 2. Attending unassigned memo SM-OTHER is forbidden (403)
        let mk_attend = || AttendMemoPayload {
            date_attended: "2026-11-18".to_string(),
            findings_operational: 1,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: Some("Checked".to_string()),
            contractor_fee: None,
            contractor_receipt_no: None,
            is_paid: None,
            proof_photos: None,
            unit_findings: None,
            status: Some("attended".to_string()),
        };

        let attend_other = attend_service_memo(
            State(state.clone()),
            menba_auth.clone(),
            Path("SM-OTHER".to_string()),
            Json(mk_attend()),
        )
        .await
        .into_response();
        assert_eq!(attend_other.status(), StatusCode::FORBIDDEN);

        // 3. Updating status directly requires tech-memos (menba.lead gets 403)
        let status_denied = update_service_memo_status(
            State(state.clone()),
            menba_auth.clone(),
            Path("SM-OWN".to_string()),
            Json(UpdateMemoStatusPayload {
                status: "attended".to_string(),
                resolution_notes: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(status_denied.status(), StatusCode::FORBIDDEN);

        // 4. Attending own assigned memo SM-OWN succeeds
        let attend_own = attend_service_memo(
            State(state),
            menba_auth,
            Path("SM-OWN".to_string()),
            Json(mk_attend()),
        )
        .await
        .into_response();
        assert_eq!(attend_own.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn login_rate_limiter_blocks_eleventh_failed_attempt() {
        let state = Arc::new(RwLock::new(seed_data()));
        let mut headers = HeaderMap::new();
        headers.insert("x-forwarded-for", HeaderValue::from_static("10.10.10.42"));

        for attempt in 1..=10 {
            let err = login(
                State(state.clone()),
                headers.clone(),
                Json(LoginPayload {
                    username: "admin".to_string(),
                    password: "wrong-password".to_string(),
                }),
            )
            .await
            .unwrap_err();
            assert_eq!(
                err.0,
                StatusCode::UNAUTHORIZED,
                "Attempt {} should return 401 UNAUTHORIZED",
                attempt
            );
        }

        let blocked = login(
            State(state),
            headers,
            Json(LoginPayload {
                username: "admin".to_string(),
                password: "admin123".to_string(),
            }),
        )
        .await
        .unwrap_err();
        assert_eq!(blocked.0, StatusCode::TOO_MANY_REQUESTS);
    }

    fn encode_standard_base64(input: &[u8]) -> String {
        const TABLE: &[u8; 64] =
            b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
        let mut i = 0;
        while i + 3 <= input.len() {
            let n =
                ((input[i] as u32) << 16) | ((input[i + 1] as u32) << 8) | (input[i + 2] as u32);
            out.push(TABLE[((n >> 18) & 0x3F) as usize] as char);
            out.push(TABLE[((n >> 12) & 0x3F) as usize] as char);
            out.push(TABLE[((n >> 6) & 0x3F) as usize] as char);
            out.push(TABLE[(n & 0x3F) as usize] as char);
            i += 3;
        }
        let rem = input.len() - i;
        if rem == 1 {
            let n = (input[i] as u32) << 16;
            out.push(TABLE[((n >> 18) & 0x3F) as usize] as char);
            out.push(TABLE[((n >> 12) & 0x3F) as usize] as char);
            out.push('=');
            out.push('=');
        } else if rem == 2 {
            let n = ((input[i] as u32) << 16) | ((input[i + 1] as u32) << 8);
            out.push(TABLE[((n >> 18) & 0x3F) as usize] as char);
            out.push(TABLE[((n >> 12) & 0x3F) as usize] as char);
            out.push(TABLE[((n >> 6) & 0x3F) as usize] as char);
            out.push('=');
        }
        out
    }

    async fn send_http_request_to_addr(
        addr: SocketAddr,
        method: &str,
        path: &str,
        headers: &[(&str, &str)],
        body: Vec<u8>,
    ) -> (u16, HashMap<String, String>, Vec<u8>) {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};

        let stream = tokio::net::TcpStream::connect(addr).await.unwrap();
        let (mut reader, mut writer) = stream.into_split();

        let mut req_head = format!(
            "{} {} HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\nContent-Length: {}\r\n",
            method,
            path,
            body.len()
        );
        for (k, v) in headers {
            req_head.push_str(&format!("{}: {}\r\n", k, v));
        }
        req_head.push_str("\r\n");

        let write_handle = tokio::spawn(async move {
            if writer.write_all(req_head.as_bytes()).await.is_ok() && !body.is_empty() {
                let _ = writer.write_all(&body).await;
            }
            let _ = writer.flush().await;
            writer
        });

        let mut raw_resp = Vec::new();
        let _ = reader.read_to_end(&mut raw_resp).await;
        if let Ok(mut writer) = write_handle.await {
            let _ = writer.shutdown().await;
        }

        let split_pos = raw_resp
            .windows(4)
            .position(|w| w == b"\r\n\r\n")
            .expect("Expected HTTP header terminator");
        let head_str = String::from_utf8_lossy(&raw_resp[..split_pos]);
        let resp_body = raw_resp[split_pos + 4..].to_vec();

        let mut lines = head_str.lines();
        let status_line = lines.next().expect("Expected HTTP status line");
        let status_code: u16 = status_line
            .split_whitespace()
            .nth(1)
            .expect("Expected numeric status code")
            .parse()
            .unwrap();

        let mut resp_headers = HashMap::new();
        for line in lines {
            if let Some((k, v)) = line.split_once(':') {
                resp_headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
            }
        }

        (status_code, resp_headers, resp_body)
    }

    #[tokio::test]
    async fn storage_atomic_write_json_roundtrip_and_concurrent_safety() {
        let temp_dir = std::env::temp_dir().join(format!(
            "sbu_atomic_write_test_{}_{}",
            std::process::id(),
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let _ = std::fs::remove_dir_all(&temp_dir);
        std::fs::create_dir_all(&temp_dir).unwrap();

        let target = temp_dir.join("concurrent_store.json");
        let initial_batches = vec![
            ProjectBatch {
                id: "PB-001".to_string(),
                name: "Window 1".to_string(),
                description: Some("Initial batch".to_string()),
            },
            ProjectBatch {
                id: "PB-002".to_string(),
                name: "Window 2".to_string(),
                description: None,
            },
        ];

        storage::atomic_write_json(&target, &initial_batches)
            .await
            .expect("Initial atomic_write_json should succeed");

        let raw_initial = std::fs::read_to_string(&target).unwrap();
        let decoded_initial: Vec<ProjectBatch> = serde_json::from_str(&raw_initial).unwrap();
        assert_eq!(decoded_initial.len(), 2);
        assert_eq!(decoded_initial[0].name, "Window 1");

        // Spawn 16 concurrent writers targeting the exact same store path
        let mut handles = Vec::new();
        for worker_idx in 0..16usize {
            let path_clone = target.clone();
            handles.push(tokio::spawn(async move {
                let items: Vec<BarangayItem> = (0..40usize)
                    .map(|i| BarangayItem {
                        id: format!("BGY-{:02}-{:03}", worker_idx, i),
                        name: format!("Sitio Worker {} Item {}", worker_idx, i),
                        municipality: Some("Digos City".to_string()),
                    })
                    .collect();
                storage::atomic_write_json(&path_clone, &items).await
            }));
        }

        for h in handles {
            let write_res = h.await.unwrap();
            assert!(write_res.is_ok(), "Concurrent atomic write failed: {:?}", write_res);
        }

        // Verify final file is valid complete JSON (not torn) and zero .tmp files remain
        let final_raw = std::fs::read_to_string(&target).unwrap();
        let final_items: Vec<BarangayItem> =
            serde_json::from_str(&final_raw).expect("Final concurrent file must be valid JSON");
        assert_eq!(final_items.len(), 40);

        let leftover_tmps: Vec<_> = std::fs::read_dir(&temp_dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().contains(".tmp."))
            .collect();
        assert!(leftover_tmps.is_empty(), "No .tmp files should remain after atomic writes");

        let _ = std::fs::remove_dir_all(&temp_dir);
    }

    #[tokio::test]
    async fn seven_newly_persisted_collections_persist_and_reload_cleanly() {
        let temp_dir = std::env::temp_dir().join(format!(
            "sbu_seven_stores_test_{}_{}",
            std::process::id(),
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or(1)
        ));
        let _ = std::fs::remove_dir_all(&temp_dir);
        std::fs::create_dir_all(&temp_dir).unwrap();

        let mut initial = seed_data();
        load_all_stores(&mut initial, &temp_dir).unwrap();
        assert!(!initial.personnel_types.is_empty());
        assert!(!initial.project_batches.is_empty());
        assert!(!initial.barangays_list.is_empty());
        assert!(!initial.projects.is_empty());
        assert!(!initial.mco_accounts.is_empty());

        let first_mco_id = initial.mco_accounts[0].id.clone();
        let state = Arc::new(RwLock::new(initial));
        let admin_auth = auth_for(&state, "admin");

        // 1. personnel_types
        let (pt_status, Json(created_pt)) = create_personnel_type(
            State(state.clone()),
            admin_auth.clone(),
            Json(CreatePersonnelTypePayload {
                name: "Solar QA Inspector".to_string(),
                category: Some("Technical".to_string()),
            }),
        )
        .await
        .expect("create_personnel_type should succeed");
        assert_eq!(pt_status, StatusCode::CREATED);

        // 2. project_batches (+ create_project + cascading batch rename)
        let (pb_status, Json(created_pb)) = create_project_batch(
            State(state.clone()),
            admin_auth.clone(),
            Json(CreateProjectBatchPayload {
                name: "Batch Expansion X".to_string(),
                description: Some("Phase 3 test batch".to_string()),
            }),
        )
        .await
        .expect("create_project_batch should succeed");
        assert_eq!(pb_status, StatusCode::CREATED);

        // 3. projects
        let prj_resp = create_project(
            State(state.clone()),
            admin_auth.clone(),
            Json(CreateProjectPayload {
                name: "Kiblawan Off-Grid Microgrid".to_string(),
                location: "Kiblawan, Davao del Sur".to_string(),
                capacity_kwp: 42.5,
                date_implemented: "2026-11-18".to_string(),
                batch: "Batch Expansion X".to_string(),
                status: "Fully Operational".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(prj_resp.status(), StatusCode::CREATED);

        // Rename project batch -> cascades into projects_store.json as well
        let Json(renamed_pb) = update_project_batch(
            State(state.clone()),
            admin_auth.clone(),
            Path(created_pb.id.clone()),
            Json(UpdateProjectBatchPayload {
                name: "Batch Expansion X-Renamed".to_string(),
                description: Some("Renamed description".to_string()),
            }),
        )
        .await
        .expect("update_project_batch should succeed");
        assert_eq!(renamed_pb.name, "Batch Expansion X-Renamed");

        // 4. barangays_list
        let (bgy_status, Json(created_bgy)) = create_barangay(
            State(state.clone()),
            admin_auth.clone(),
            Json(CreateBarangayPayload {
                name: "Sitio Kalinaw, Kiblawan".to_string(),
                municipality: Some("Kiblawan".to_string()),
            }),
        )
        .await
        .expect("create_barangay should succeed");
        assert_eq!(bgy_status, StatusCode::CREATED);

        // 5. barangay_visits
        let visit_resp = create_barangay_visit(
            State(state.clone()),
            admin_auth.clone(),
            Json(BarangayVisitPayload {
                barangay: created_bgy.name.clone(),
                visit_date: Some("2026-11-18".to_string()),
                remarks: "Initial site verification".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(visit_resp.status(), StatusCode::CREATED);

        // 6. unit_movements
        let mv_resp = create_unit_movement(
            State(state.clone()),
            admin_auth.clone(),
            Json(UnitMovementPayload {
                movement_number: "UM-REF-9001".to_string(),
                date: "2026-11-18".to_string(),
                project_batch: "Batch Expansion X-Renamed".to_string(),
                barangay: created_bgy.name.clone(),
                account_name: "Juan Dela Cruz".to_string(),
                account_no: "ACC-9001".to_string(),
                unit_serial_no: "USN-9001".to_string(),
                pv_serial_no: "PVSN-9001".to_string(),
                activity_type: "Installation".to_string(),
                previous_location: "DASURECO Warehouse".to_string(),
                new_location: created_bgy.name.clone(),
                personnel: "Reynaldo Santos".to_string(),
                status: "Verified".to_string(),
                remarks: "Installed cleanly".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(mv_resp.status(), StatusCode::CREATED);

        // 7. mco_accounts
        let mco_resp = toggle_mco_account_tag(
            State(state.clone()),
            admin_auth,
            Path(first_mco_id.clone()),
            Json(ToggleAccountTagPayload {
                status: "Dormant".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(mco_resp.status(), StatusCode::OK);

        // Confirm all 7 store files exist on disk
        for store_file in [
            "personnel_types_store.json",
            "project_batches_store.json",
            "barangays_store.json",
            "unit_movements_store.json",
            "barangay_visits_store.json",
            "projects_store.json",
            "mco_accounts_store.json",
        ] {
            assert!(
                temp_dir.join(store_file).exists(),
                "Expected store file '{}' to exist on disk",
                store_file
            );
        }

        // Reload into fresh state and verify all 7 collections persisted
        let mut reloaded = seed_data();
        load_all_stores(&mut reloaded, &temp_dir).unwrap();

        assert!(reloaded
            .personnel_types
            .iter()
            .any(|pt| pt.id == created_pt.id && pt.name == "Solar QA Inspector"));
        assert!(reloaded
            .project_batches
            .iter()
            .any(|b| b.id == created_pb.id && b.name == "Batch Expansion X-Renamed"));
        assert!(reloaded
            .barangays_list
            .iter()
            .any(|b| b.id == created_bgy.id && b.name == "Sitio Kalinaw, Kiblawan"));
        assert!(reloaded
            .unit_movements
            .iter()
            .any(|m| m.movement_number == "UM-REF-9001" && m.status == "Verified"));
        assert!(reloaded
            .barangay_visits
            .iter()
            .any(|v| v.barangay == "Sitio Kalinaw, Kiblawan"));
        assert!(reloaded
            .projects
            .iter()
            .any(|p| p.name == "Kiblawan Off-Grid Microgrid" && p.batch == "Batch Expansion X-Renamed"));
        assert_eq!(
            reloaded
                .mco_accounts
                .iter()
                .find(|a| a.id == first_mco_id)
                .unwrap()
                .status,
            "Dormant"
        );

        let _ = std::fs::remove_dir_all(&temp_dir);
    }

    #[tokio::test]
    async fn proof_photo_validation_rejects_svg_urls_bad_magic_oversize_and_accepts_raster() {
        let mk_photo = |id: &str, url: String| ProofPhoto {
            id: id.to_string(),
            label: "Proof".to_string(),
            photo_url: url,
            timestamp: "2026-11-18 10:00".to_string(),
        };

        let valid_jpeg_bytes = vec![0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, b'J', b'F', b'I', b'F'];
        let valid_png_bytes = vec![0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00];
        let valid_webp_bytes = b"RIFF\x04\x00\x00\x00WEBP".to_vec();

        let valid_jpeg_url = format!(
            "data:image/jpeg;base64,{}",
            encode_standard_base64(&valid_jpeg_bytes)
        );
        let valid_png_url = format!(
            "data:image/png;base64,{}",
            encode_standard_base64(&valid_png_bytes)
        );
        let valid_webp_url = format!(
            "data:image/webp;base64,{}",
            encode_standard_base64(&valid_webp_bytes)
        );

        // 1. Rejects SVG data URL
        let svg_url = format!(
            "data:image/svg+xml;base64,{}",
            encode_standard_base64(b"<svg onload='alert(1)'></svg>")
        );
        let err_svg = validate_proof_photos_slice(&[mk_photo("p1", svg_url.clone())], "Unit #1")
            .unwrap_err();
        assert_eq!(err_svg.0, StatusCode::BAD_REQUEST);

        // 2. Rejects remote https:// URL
        let err_https = validate_proof_photos_slice(
            &[mk_photo("p1", "https://attacker.example/track.jpg".to_string())],
            "Unit #1",
        )
        .unwrap_err();
        assert_eq!(err_https.0, StatusCode::BAD_REQUEST);

        // 3. Rejects >3 proof photos
        let four_photos = vec![
            mk_photo("p1", valid_jpeg_url.clone()),
            mk_photo("p2", valid_png_url.clone()),
            mk_photo("p3", valid_webp_url.clone()),
            mk_photo("p4", valid_jpeg_url.clone()),
        ];
        let err_too_many = validate_proof_photos_slice(&four_photos, "Unit #1").unwrap_err();
        assert_eq!(err_too_many.0, StatusCode::BAD_REQUEST);

        // 4. Rejects bad magic bytes disguised as image/jpeg
        let bad_magic_url = format!(
            "data:image/jpeg;base64,{}",
            encode_standard_base64(b"NOT_A_VALID_JPEG_FILE")
        );
        let err_magic = validate_proof_photos_slice(&[mk_photo("p1", bad_magic_url)], "Unit #1")
            .unwrap_err();
        assert_eq!(err_magic.0, StatusCode::BAD_REQUEST);

        // 5. Rejects >500 KB decoded payload even with valid JPEG magic header
        let mut oversize_bytes = vec![0xFF, 0xD8, 0xFF, 0xE0];
        oversize_bytes.resize(MAX_PROOF_PHOTO_DECODED_BYTES + 32, 0xAA);
        let oversize_url = format!(
            "data:image/jpeg;base64,{}",
            encode_standard_base64(&oversize_bytes)
        );
        let err_oversize =
            validate_proof_photos_slice(&[mk_photo("p1", oversize_url)], "Unit #1").unwrap_err();
        assert_eq!(err_oversize.0, StatusCode::BAD_REQUEST);

        // 6. Verify attend_service_memo rejects SVG and accepts valid JPEG + PNG + WebP (3 photos)
        let mut initial = seed_data();
        initial.service_memos.push(ServiceMemo {
            id: "SM-PHOTO-TEST".to_string(),
            memo_number: "SM-2026-999".to_string(),
            memo_type: "dasureco".to_string(),
            title: "Photo Validation Ticket".to_string(),
            incident_description: "Inspect unit".to_string(),
            assigned_personnel: vec!["Reynaldo Santos".to_string()],
            project_batch: "Window 1".to_string(),
            barangays: vec!["Asbang, Matanao".to_string()],
            nature_of_request: vec!["Maintenance".to_string()],
            priority: "medium".to_string(),
            units_for_inspection: 1,
            date_created: "2026-11-18".to_string(),
            date_attended: None,
            status: "unattended".to_string(),
            findings_operational: 0,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: None,
            contractor_fee: None,
            contractor_receipt_no: None,
            is_paid: None,
            proof_photos: Vec::new(),
            unit_findings: Vec::new(),
        });
        let state = Arc::new(RwLock::new(initial));
        let admin_auth = auth_for(&state, "admin");

        let svg_attend_resp = attend_service_memo(
            State(state.clone()),
            admin_auth.clone(),
            Path("SM-PHOTO-TEST".to_string()),
            Json(AttendMemoPayload {
                date_attended: "2026-11-18".to_string(),
                findings_operational: 1,
                findings_tampered: 0,
                findings_battery_replacement: 0,
                findings_unit_replacement: 0,
                findings_fire_damaged: 0,
                findings_other: 0,
                findings_notes: None,
                contractor_fee: None,
                contractor_receipt_no: None,
                is_paid: None,
                proof_photos: Some(vec![mk_photo("svg1", svg_url)]),
                unit_findings: None,
                status: Some("attended".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(svg_attend_resp.status(), StatusCode::BAD_REQUEST);

        let valid_three = vec![
            mk_photo("p1", valid_jpeg_url),
            mk_photo("p2", valid_png_url),
            mk_photo("p3", valid_webp_url),
        ];
        let ok_attend_resp = attend_service_memo(
            State(state),
            admin_auth,
            Path("SM-PHOTO-TEST".to_string()),
            Json(AttendMemoPayload {
                date_attended: "2026-11-18".to_string(),
                findings_operational: 1,
                findings_tampered: 0,
                findings_battery_replacement: 0,
                findings_unit_replacement: 0,
                findings_fire_damaged: 0,
                findings_other: 0,
                findings_notes: Some("All three raster formats validated".to_string()),
                contractor_fee: None,
                contractor_receipt_no: None,
                is_paid: None,
                proof_photos: None,
                unit_findings: Some(vec![UnitFinding {
                    id: "UF-PHOTO-1".to_string(),
                    finding_category: "operational".to_string(),
                    owner_name: "Maria Clara".to_string(),
                    item_inspected: "System Unit".to_string(),
                    item_other_specify: None,
                    serial_number: "SN-PHOTO-1".to_string(),
                    location: "Asbang, Matanao".to_string(),
                    proof_photos: valid_three,
                    remarks: "Clean installation".to_string(),
                    recorded_by: Some("Admin".to_string()),
                    recorded_at: "2026-11-18 10:05".to_string(),
                    inspection_date: Some("2026-11-18".to_string()),
                }]),
                status: Some("attended".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(ok_attend_resp.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn router_enforces_cors_allowlist_and_security_headers_on_api_health() {
        let state = Arc::new(RwLock::new(seed_data()));
        let app = build_app_router_with_cors(
            state.clone(),
            build_cors_layer_from_origins(""),
        );

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        // 1. Allowed default origin receives Access-Control-Allow-Origin + security headers + Cache-Control: no-store
        let (status, headers, _) = send_http_request_to_addr(
            addr,
            "GET",
            "/api/health",
            &[("Origin", "https://dasureco-sbu.pages.dev")],
            Vec::new(),
        )
        .await;
        assert_eq!(status, 200);
        assert_eq!(
            headers.get("access-control-allow-origin").map(String::as_str),
            Some("https://dasureco-sbu.pages.dev")
        );
        assert_eq!(
            headers.get("x-content-type-options").map(String::as_str),
            Some("nosniff")
        );
        assert_eq!(
            headers.get("x-frame-options").map(String::as_str),
            Some("DENY")
        );
        assert_eq!(
            headers.get("referrer-policy").map(String::as_str),
            Some("strict-origin-when-cross-origin")
        );
        assert_eq!(
            headers.get("cache-control").map(String::as_str),
            Some("no-store")
        );

        // 2. Disallowed origin does NOT receive Access-Control-Allow-Origin
        let (evil_status, evil_headers, _) = send_http_request_to_addr(
            addr,
            "GET",
            "/api/health",
            &[("Origin", "https://evil-attacker.example.com")],
            Vec::new(),
        )
        .await;
        assert_eq!(evil_status, 200);
        assert!(
            !evil_headers.contains_key("access-control-allow-origin"),
            "Disallowed origin must not be reflected in Access-Control-Allow-Origin"
        );

        // 3. Preflight OPTIONS allows DELETE and x-admin-password for whitelisted origin
        let (pre_status, pre_headers, _) = send_http_request_to_addr(
            addr,
            "OPTIONS",
            "/api/health",
            &[
                ("Origin", "http://localhost:3000"),
                ("Access-Control-Request-Method", "DELETE"),
                (
                    "Access-Control-Request-Headers",
                    "content-type, authorization, x-admin-password",
                ),
            ],
            Vec::new(),
        )
        .await;
        assert!(pre_status == 200 || pre_status == 204);
        assert_eq!(
            pre_headers.get("access-control-allow-origin").map(String::as_str),
            Some("http://localhost:3000")
        );
        let allow_headers_lower = pre_headers
            .get("access-control-allow-headers")
            .cloned()
            .unwrap_or_default()
            .to_ascii_lowercase();
        assert!(allow_headers_lower.contains("x-admin-password"));

        server.abort();

        // 4. Custom SBU_CORS_ORIGINS list works as expected
        let custom_app = build_app_router_with_cors(
            state,
            build_cors_layer_from_origins("https://intranet.dasureco.ph, http://127.0.0.1:4173"),
        );
        let custom_listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let custom_addr = custom_listener.local_addr().unwrap();
        let custom_server = tokio::spawn(async move {
            let _ = axum::serve(custom_listener, custom_app).await;
        });

        let (_, custom_headers, _) = send_http_request_to_addr(
            custom_addr,
            "GET",
            "/api/health",
            &[("Origin", "https://intranet.dasureco.ph")],
            Vec::new(),
        )
        .await;
        assert_eq!(
            custom_headers.get("access-control-allow-origin").map(String::as_str),
            Some("https://intranet.dasureco.ph")
        );
        custom_server.abort();
    }

    #[tokio::test]
    async fn scoped_body_limits_enforce_2mb_global_and_15mb_on_upload_routes() {
        let state = Arc::new(RwLock::new(seed_data()));
        let app = build_app_router(state);

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        let admin_token = auth::issue_session_token("PERS-001", "admin");
        let auth_header = format!("Bearer {}", admin_token);

        // 1. Standard route (2 MB limit): 2.3 MB JSON body must be rejected with 413 PAYLOAD_TOO_LARGE
        let mut standard_oversize = br#"{"name":""#.to_vec();
        standard_oversize.resize(2 * 1024 * 1024 + 300 * 1024, b'A');
        standard_oversize.extend_from_slice(
            br#"","location":"Digos","capacity_kwp":10.0,"date_implemented":"2026-11-18","batch":"Batch 1","status":"Operational"}"#,
        );
        let (std_status, _, _) = send_http_request_to_addr(
            addr,
            "POST",
            "/api/general/projects",
            &[
                ("Authorization", &auth_header),
                ("Content-Type", "application/json"),
            ],
            standard_oversize,
        )
        .await;
        assert_eq!(
            std_status, 413,
            "Standard routes must reject bodies > 2 MB with 413 Payload Too Large"
        );

        // 2. Upload route (15 MB limit): ~2.5 MB valid JSON body (> 2 MB, < 15 MB) succeeds with 200 OK
        let base_import_json = br#"{"period":"2026-11","preserveManualOverrides":false,"fileName":"vw_account_status.xlsx","records":[{"userCode":"MCO-LIMIT-1","userName":"Limit Test","address":"Goma, Digos","accountStatus":"ACTIVE"}]}"#;
        let mut medium_upload_body = Vec::with_capacity(2 * 1024 * 1024 + 512 * 1024);
        medium_upload_body.extend_from_slice(base_import_json);
        medium_upload_body.resize(2 * 1024 * 1024 + 512 * 1024, b' ');

        let (med_status, _, _) = send_http_request_to_addr(
            addr,
            "POST",
            "/api/account-status/import",
            &[
                ("Authorization", &auth_header),
                ("Content-Type", "application/json"),
            ],
            medium_upload_body,
        )
        .await;
        assert_eq!(
            med_status, 200,
            "Upload route /api/account-status/import must accept >2 MB (<=15 MB) payloads"
        );

        // 3. Upload route (15 MB limit): >15 MB JSON body on /api/account-status/import is rejected with 413
        let mut huge_json_body = Vec::with_capacity(15 * 1024 * 1024 + 256 * 1024);
        huge_json_body.extend_from_slice(base_import_json);
        huge_json_body.resize(15 * 1024 * 1024 + 256 * 1024, b' ');

        let (huge_json_status, _, _) = send_http_request_to_addr(
            addr,
            "POST",
            "/api/account-status/import",
            &[
                ("Authorization", &auth_header),
                ("Content-Type", "application/json"),
            ],
            huge_json_body,
        )
        .await;
        assert_eq!(
            huge_json_status, 413,
            "Upload route /api/account-status/import must reject >15 MB payloads with 413"
        );

        // 4. Multipart upload route (15 MB limit): >15 MB multipart body on /api/monthly-reports/extract is rejected with 413
        let boundary = "----SbuBoundaryLimitTest";
        let part_head = format!(
            "--{}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"oversize.xlsx\"\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n",
            boundary
        );
        let part_tail = format!("\r\n--{}--\r\n", boundary);
        let mut huge_multipart = Vec::with_capacity(15 * 1024 * 1024 + 256 * 1024);
        huge_multipart.extend_from_slice(part_head.as_bytes());
        huge_multipart.resize(15 * 1024 * 1024 + 200 * 1024, b'P');
        huge_multipart.extend_from_slice(part_tail.as_bytes());

        let mp_content_type = format!("multipart/form-data; boundary={}", boundary);
        let (huge_mp_status, _, _) = send_http_request_to_addr(
            addr,
            "POST",
            "/api/monthly-reports/extract",
            &[
                ("Authorization", &auth_header),
                ("Content-Type", &mp_content_type),
            ],
            huge_multipart,
        )
        .await;
        assert_eq!(
            huge_mp_status, 413,
            "Multipart upload route /api/monthly-reports/extract must reject >15 MB payloads with 413"
        );

        server.abort();
    }

    fn build_pdf_multipart_body(
        boundary: &str,
        title: &str,
        reference_no: Option<&str>,
        date_issued: &str,
        filename: &str,
        file_bytes: &[u8],
    ) -> Vec<u8> {
        let mut body = Vec::new();
        for (name, val) in [("title", title), ("date", date_issued)] {
            body.extend_from_slice(
                format!(
                    "--{}\r\nContent-Disposition: form-data; name=\"{}\"\r\n\r\n{}\r\n",
                    boundary, name, val
                )
                .as_bytes(),
            );
        }
        if let Some(ref_val) = reference_no {
            body.extend_from_slice(
                format!(
                    "--{}\r\nContent-Disposition: form-data; name=\"reference_no\"\r\n\r\n{}\r\n",
                    boundary, ref_val
                )
                .as_bytes(),
            );
        }
        body.extend_from_slice(
            format!(
                "--{}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{}\"\r\nContent-Type: application/pdf\r\n\r\n",
                boundary, filename
            )
            .as_bytes(),
        );
        body.extend_from_slice(file_bytes);
        body.extend_from_slice(format!("\r\n--{}--\r\n", boundary).as_bytes());
        body
    }

    #[tokio::test]
    async fn institutional_pdf_archive_upload_stream_rbac_persistence_and_admin_delete() {
        let nonce = chrono::Utc::now().timestamp_nanos_opt().unwrap_or(1);
        let temp_root = std::env::temp_dir().join(format!("sbu_inst_pdf_test_{}", nonce));
        let temp_data_dir = temp_root.join("data");
        let temp_pdf_dir = temp_root.join("pdf_archives");
        std::fs::create_dir_all(&temp_data_dir).unwrap();
        std::fs::create_dir_all(&temp_pdf_dir).unwrap();

        let mut initial = seed_data();
        load_all_stores(&mut initial, &temp_data_dir).unwrap();
        initial.institutional_pdf_storage_dir = Some(temp_pdf_dir.clone());

        let state = Arc::new(RwLock::new(initial));
        let app = build_app_router(state.clone());

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let _ = axum::serve(listener, app).await;
        });

        let admin_token = auth::issue_session_token("PERS-001", "admin");
        let admin_auth = format!("Bearer {}", admin_token);

        // Ensure a non-admin staff user with inst-resolutions and one without inst-resolutions
        let (inst_staff_id, inst_staff_user, no_inst_id, no_inst_user) = {
            let mut guard = state.write().unwrap();
            let mut inst_user = guard
                .personnel_accounts
                .iter()
                .find(|u| !u.is_admin && u.allowed_subtabs.iter().any(|s| s == "inst-resolutions"))
                .map(|u| (u.id.clone(), u.username.clone()));

            if inst_user.is_none() {
                if let Some(u) = guard.personnel_accounts.iter_mut().find(|u| !u.is_admin) {
                    u.allowed_subtabs.push("inst-resolutions".to_string());
                    inst_user = Some((u.id.clone(), u.username.clone()));
                }
            }
            let (i_id, i_uname) = inst_user.expect("Staff user should exist in seed data");

            let (n_id, n_uname) = guard
                .personnel_accounts
                .iter()
                .find(|u| !u.is_admin && !u.allowed_subtabs.iter().any(|s| s == "inst-resolutions"))
                .map(|u| (u.id.clone(), u.username.clone()))
                .expect("Non-institutional staff user should exist in seed data");

            (i_id, i_uname, n_id, n_uname)
        };
        let staff_auth = format!("Bearer {}", auth::issue_session_token(&inst_staff_id, &inst_staff_user));
        let no_inst_auth = format!("Bearer {}", auth::issue_session_token(&no_inst_id, &no_inst_user));

        // 1. Invalid category rejected with 400
        let (bad_cat_status, _, _) = send_http_request_to_addr(
            addr,
            "GET",
            "/api/institutional/invalid-cat/documents",
            &[("Authorization", &admin_auth)],
            Vec::new(),
        )
        .await;
        assert_eq!(bad_cat_status, 400);

        // 2. Unauthorized user blocked with 403
        let (forbid_status, _, _) = send_http_request_to_addr(
            addr,
            "GET",
            "/api/institutional/resolutions/documents",
            &[("Authorization", &no_inst_auth)],
            Vec::new(),
        )
        .await;
        assert_eq!(forbid_status, 403);

        // 3. Reject spoofed non-PDF content even with .pdf filename
        let boundary = "----InstPdfTestBoundary";
        let mp_ct = format!("multipart/form-data; boundary={}", boundary);
        let fake_pdf = build_pdf_multipart_body(
            boundary,
            "Fake HTML PDF",
            None,
            "2026-11-19",
            "fake.pdf",
            b"<html><body>Not a PDF</body></html>",
        );
        let (spoof_status, _, _) = send_http_request_to_addr(
            addr,
            "POST",
            "/api/institutional/resolutions/documents",
            &[("Authorization", &admin_auth), ("Content-Type", &mp_ct)],
            fake_pdf,
        )
        .await;
        assert_eq!(spoof_status, 400);

        // 4. Upload valid PDF without reference_no as authorized staff
        let valid_pdf_bytes = b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n";
        let valid_body = build_pdf_multipart_body(
            boundary,
            "Board Resolution on Solar Tariff",
            None,
            "2026-11-19",
            "BOD Resolution 099.pdf",
            valid_pdf_bytes,
        );
        let (up_status, _, up_resp_body) = send_http_request_to_addr(
            addr,
            "POST",
            "/api/institutional/resolutions/documents",
            &[("Authorization", &staff_auth), ("Content-Type", &mp_ct)],
            valid_body,
        )
        .await;
        assert_eq!(up_status, 201, "Valid PDF upload should return 201 Created");
        let uploaded: InstitutionalPdfDocument = serde_json::from_slice(&up_resp_body).unwrap();
        assert_eq!(uploaded.category, "resolutions");
        assert_eq!(uploaded.reference_no, "");
        assert_eq!(uploaded.uploaded_by_username, inst_staff_user);

        let expected_disk_file = temp_pdf_dir
            .join("resolutions")
            .join(&uploaded.stored_filename);
        assert!(
            expected_disk_file.exists(),
            "Uploaded PDF binary must exist at {:?}",
            expected_disk_file
        );

        // 5. Verify reload persistence from JSON ledger
        let mut reloaded = seed_data();
        load_all_stores(&mut reloaded, &temp_data_dir).unwrap();
        assert_eq!(reloaded.institutional_pdfs.len(), 1);
        assert_eq!(reloaded.institutional_pdfs[0].id, uploaded.id);

        // 6. Stream inline and attachment download
        let file_path = format!("/api/institutional/resolutions/documents/{}/file", uploaded.id);
        let (stream_status, stream_headers, stream_bytes) = send_http_request_to_addr(
            addr,
            "GET",
            &file_path,
            &[("Authorization", &admin_auth)],
            Vec::new(),
        )
        .await;
        assert_eq!(stream_status, 200);
        assert_eq!(
            stream_headers.get("content-type").map(String::as_str),
            Some("application/pdf")
        );
        assert!(stream_headers
            .get("content-disposition")
            .is_some_and(|v| v.starts_with("inline;")));
        assert_eq!(stream_bytes, valid_pdf_bytes);

        let dl_path = format!("{}?download=1", file_path);
        let (dl_status, dl_headers, _) = send_http_request_to_addr(
            addr,
            "GET",
            &dl_path,
            &[("Authorization", &admin_auth)],
            Vec::new(),
        )
        .await;
        assert_eq!(dl_status, 200);
        assert!(dl_headers
            .get("content-disposition")
            .is_some_and(|v| v.starts_with("attachment;")));

        // 7. Non-admin uploader CANNOT delete (Admin-only policy)
        let del_path = format!("/api/institutional/resolutions/documents/{}", uploaded.id);
        let (staff_del_status, _, _) = send_http_request_to_addr(
            addr,
            "DELETE",
            &del_path,
            &[
                ("Authorization", &staff_auth),
                ("Content-Type", "application/json"),
                ("X-Admin-Password", "pass123"),
            ],
            br#"{"password":"pass123"}"#.to_vec(),
        )
        .await;
        assert_eq!(staff_del_status, 403);
        assert!(expected_disk_file.exists());

        // 8. Admin with wrong password gets 401 and record stays intact
        let (bad_pw_status, _, _) = send_http_request_to_addr(
            addr,
            "DELETE",
            &del_path,
            &[
                ("Authorization", &admin_auth),
                ("Content-Type", "application/json"),
                ("X-Admin-Password", "wrongpass"),
            ],
            br#"{"password":"wrongpass"}"#.to_vec(),
        )
        .await;
        assert_eq!(bad_pw_status, 401);
        assert!(expected_disk_file.exists());

        // 9. Admin with valid password deletes both ledger entry and binary file
        let (ok_del_status, _, _) = send_http_request_to_addr(
            addr,
            "DELETE",
            &del_path,
            &[
                ("Authorization", &admin_auth),
                ("Content-Type", "application/json"),
                ("X-Admin-Password", "admin123"),
            ],
            br#"{"password":"admin123"}"#.to_vec(),
        )
        .await;
        assert_eq!(ok_del_status, 200);
        assert!(!expected_disk_file.exists());

        let mut reloaded_after_del = seed_data();
        load_all_stores(&mut reloaded_after_del, &temp_data_dir).unwrap();
        assert!(reloaded_after_del.institutional_pdfs.is_empty());

        server.abort();
        let _ = std::fs::remove_dir_all(&temp_root);
    }

    #[tokio::test]
    async fn assigned_tasks_secretary_rbac_assignee_updates_and_persistence() {
        let temp_store = std::env::temp_dir().join(format!(
            "sbu_assigned_tasks_test_{}.json",
            chrono::Local::now().timestamp_nanos_opt().unwrap_or(0)
        ));
        let _ = std::fs::remove_file(&temp_store);

        let mut initial = seed_data();
        let staff_hash = auth::hash_password("pass1234").unwrap();
        initial.personnel_accounts.push(PersonnelAccount {
            id: "PERS-SEC-01".to_string(),
            name: "SBU Secretary".to_string(),
            username: "sbu.secretary".to_string(),
            password: staff_hash,
            personnel_type: "Institutional / ISD Officer".to_string(),
            contact: "+63 917 111 2222".to_string(),
            allowed_subtabs: vec![
                "general-calendar".to_string(),
                "general-calendar-secretary".to_string(),
                "general-my-tasks".to_string(),
            ],
            is_admin: false,
            is_secretary: true,
            is_active: true,
            has_password: true,
            created_at: "2026-11-19".to_string(),
        });
        load_assigned_tasks_store(&mut initial, &temp_store);
        let state = Arc::new(RwLock::new(initial));

        let sec_auth = auth_for(&state, "sbu.secretary");
        let engr_auth = auth_for(&state, "engr.delacruz");
        let tech_auth = auth_for(&state, "tech.santos");

        // 1. Non-secretary gets 403 Forbidden on GET /tasks and POST /tasks
        let forbidden_all = list_assigned_tasks(State(state.clone()), engr_auth.clone())
            .await
            .into_response();
        assert_eq!(forbidden_all.status(), StatusCode::FORBIDDEN);

        let create_payload = CreateAssignedTaskPayload {
            title: "Prepare Q4 Solar Feeder Inspection Summary".to_string(),
            description: "Compile Brgy. Kapatagan and Matanao feeder readings.".to_string(),
            assigned_to_user_id: "PERS-002".to_string(), // engr.delacruz
            due_date: "2026-11-25".to_string(),
            priority: "High".to_string(),
            status: "Pending".to_string(),
            group_id: Some("GRP-2026-TEST".to_string()),
        };

        let forbidden_create = create_assigned_task(
            State(state.clone()),
            engr_auth.clone(),
            Json(create_payload.clone()),
        )
        .await
        .into_response();
        assert_eq!(forbidden_create.status(), StatusCode::FORBIDDEN);

        // 2. Secretary creates task -> SBU-TSK-YYYY-0001
        let create_ok = create_assigned_task(
            State(state.clone()),
            sec_auth.clone(),
            Json(create_payload),
        )
        .await
        .into_response();
        assert_eq!(create_ok.status(), StatusCode::CREATED);
        let created: AssignedTask = json_body(create_ok).await;
        assert!(created.id.starts_with("SBU-TSK-"));
        assert!(created.id.ends_with("-0001"));
        assert_eq!(created.group_id.as_deref(), Some("GRP-2026-TEST"));
        assert_eq!(created.assigned_to_name, "Engr. Jerry Dela Cruz");
        assert_eq!(created.assigned_by_name, "SBU Secretary");
        assert!(created.completed_at.is_none());

        // 3. Secretary sees it in /tasks; engr.delacruz sees it in /tasks/mine; tech.santos sees empty /tasks/mine
        let sec_list_resp = list_assigned_tasks(State(state.clone()), sec_auth.clone())
            .await
            .into_response();
        assert_eq!(sec_list_resp.status(), StatusCode::OK);
        let sec_list: Vec<AssignedTask> = json_body(sec_list_resp).await;
        assert_eq!(sec_list.len(), 1);

        let engr_mine_resp = list_my_assigned_tasks(State(state.clone()), engr_auth.clone())
            .await
            .into_response();
        let engr_mine: Vec<AssignedTask> = json_body(engr_mine_resp).await;
        assert_eq!(engr_mine.len(), 1);

        let tech_mine_resp = list_my_assigned_tasks(State(state.clone()), tech_auth.clone())
            .await
            .into_response();
        let tech_mine: Vec<AssignedTask> = json_body(tech_mine_resp).await;
        assert!(tech_mine.is_empty());

        // 4. Another non-secretary user cannot update engr.delacruz's task status or remarks
        let cross_patch = update_assigned_task_status(
            State(state.clone()),
            tech_auth.clone(),
            Path(created.id.clone()),
            Json(UpdateAssignedTaskStatusPayload {
                status: Some("Completed".to_string()),
                personnel_remarks: Some("Attempted hijack".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(cross_patch.status(), StatusCode::FORBIDDEN);

        // 4b. Even the assignee cannot change task status directly (403 Forbidden), only Secretary/Admin can
        let assignee_status_forbidden = update_assigned_task_status(
            State(state.clone()),
            engr_auth.clone(),
            Path(created.id.clone()),
            Json(UpdateAssignedTaskStatusPayload {
                status: Some("Completed".to_string()),
                personnel_remarks: Some("Done".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(assignee_status_forbidden.status(), StatusCode::FORBIDDEN);

        // 5. Assignee CAN save personnel_remarks without changing status
        let remarks_patch = update_assigned_task_status(
            State(state.clone()),
            engr_auth.clone(),
            Path(created.id.clone()),
            Json(UpdateAssignedTaskStatusPayload {
                status: None,
                personnel_remarks: Some("Uploaded feeder readings to shared folder.".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(remarks_patch.status(), StatusCode::OK);
        let with_remarks: AssignedTask = json_body(remarks_patch).await;
        assert_eq!(with_remarks.status, "Pending");
        assert_eq!(with_remarks.personnel_remarks, "Uploaded feeder readings to shared folder.");
        assert!(with_remarks.completed_at.is_none());

        // 5b. Secretary toggles status -> Completed sets completed_at and preserves remarks
        let sec_complete = update_assigned_task_status(
            State(state.clone()),
            sec_auth.clone(),
            Path(created.id.clone()),
            Json(UpdateAssignedTaskStatusPayload {
                status: Some("Completed".to_string()),
                personnel_remarks: None,
            }),
        )
        .await
        .into_response();
        assert_eq!(sec_complete.status(), StatusCode::OK);
        let patched: AssignedTask = json_body(sec_complete).await;
        assert_eq!(patched.status, "Completed");
        assert_eq!(patched.personnel_remarks, "Uploaded feeder readings to shared folder.");
        assert!(patched.completed_at.is_some());

        // 6. Non-secretary cannot PUT or DELETE; Secretary can reload from disk and DELETE
        let forbidden_del = delete_assigned_task(
            State(state.clone()),
            engr_auth,
            Path(created.id.clone()),
        )
        .await
        .into_response();
        assert_eq!(forbidden_del.status(), StatusCode::FORBIDDEN);

        let mut reloaded = seed_data();
        load_assigned_tasks_store(&mut reloaded, &temp_store);
        assert_eq!(reloaded.assigned_tasks.len(), 1);
        assert_eq!(reloaded.assigned_tasks[0].id, created.id);
        assert_eq!(reloaded.assigned_tasks[0].group_id.as_deref(), Some("GRP-2026-TEST"));
        assert_eq!(reloaded.assigned_tasks[0].status, "Completed");

        let ok_del = delete_assigned_task(
            State(state.clone()),
            sec_auth,
            Path(created.id.clone()),
        )
        .await
        .into_response();
        assert_eq!(ok_del.status(), StatusCode::OK);

        let _ = std::fs::remove_file(&temp_store);
    }

    #[tokio::test]
    async fn executive_summary_aggregates_live_stores_and_enforces_privacy_rbac() {
        let mut app = seed_data();
        let today = chrono::NaiveDate::from_ymd_opt(2026, 11, 19).unwrap();

        app.monthly_reports.clear();
        app.load_collections.clear();
        app.account_status_snapshots.clear();
        app.deliverables.clear();
        app.assigned_tasks.clear();
        app.institutional_pdfs.clear();
        app.travel_requests.clear();

        // Populate monthly reports (2026-09 and 2026-10), load collections, MCO snapshot,
        // deliverables, draft & submitted travel requests, institutional PDFs, and an assigned task.
        app.monthly_reports.push(MonthlyReport {
            id: "MR-2026-09".to_string(),
            period: "2026-09".to_string(),
            label: "September 2026".to_string(),
            uploaded_at: "2026-10-02T00:00:00Z".to_string(),
            version: 1,
            signatories: Signatories::default(),
            performance: FinancialPerformance {
                load_income: PerformanceFigure { actual: 1000.0, to_date: 9000.0 },
                total_revenues: PerformanceFigure { actual: 1000.0, to_date: 9000.0 },
                salaries: PerformanceFigure { actual: 400.0, to_date: 3600.0 },
                total_operating_expenses: PerformanceFigure { actual: 400.0, to_date: 3600.0 },
                gross_margin: PerformanceFigure { actual: 600.0, to_date: 5400.0 },
                net_margin: PerformanceFigure { actual: 600.0, to_date: 5400.0 },
                ..Default::default()
            },
            position: FinancialPosition {
                cash_and_equivalents: 500.0,
                total_assets: 500.0,
                sbu_capital: 500.0,
                total_equity_and_liabilities: 500.0,
                ..Default::default()
            },
            cash_flow_items: Vec::new(),
            subsidiary_ledgers: Vec::new(),
            meeting_minutes: None,
        });
        app.monthly_reports.push(MonthlyReport {
            id: "MR-2026-10".to_string(),
            period: "2026-10".to_string(),
            label: "October 2026".to_string(),
            uploaded_at: "2026-11-03T00:00:00Z".to_string(),
            version: 1,
            signatories: Signatories::default(),
            performance: FinancialPerformance {
                load_income: PerformanceFigure { actual: 1500.0, to_date: 10500.0 },
                total_revenues: PerformanceFigure { actual: 1500.0, to_date: 10500.0 },
                salaries: PerformanceFigure { actual: 500.0, to_date: 4100.0 },
                total_operating_expenses: PerformanceFigure { actual: 500.0, to_date: 4100.0 },
                gross_margin: PerformanceFigure { actual: 1000.0, to_date: 6400.0 },
                net_margin: PerformanceFigure { actual: 1000.0, to_date: 6400.0 },
                ..Default::default()
            },
            position: FinancialPosition {
                cash_and_equivalents: 900.0,
                total_assets: 900.0,
                sbu_capital: 900.0,
                total_equity_and_liabilities: 900.0,
                ..Default::default()
            },
            cash_flow_items: Vec::new(),
            subsidiary_ledgers: Vec::new(),
            meeting_minutes: None,
        });

        app.load_collections.push(LoadCollectionRecord {
            id: "LC-TEST-1".to_string(),
            ref_no: "LC-TEST-1".to_string(),
            project_batch: "Window 1".to_string(),
            barangay: "Alegre, Bansalan".to_string(),
            agent_code: "AG-01".to_string(),
            date_paid: "2026-11-12".to_string(),
            si_number: "SI-123".to_string(),
            amount: 2500.0,
            particulars: "Load".to_string(),
            remarks: String::new(),
            load_reference: "LR-1".to_string(),
            encoded_by: "Tester".to_string(),
            created_at: "2026-11-12T08:00:00Z".to_string(),
        });

        app.account_status_snapshots.insert(
            "2026-10".to_string(),
            AccountStatusSnapshot {
                period: "2026-10".to_string(),
                file_name: Some("oct.xlsx".to_string()),
                uploaded_at: Some("2026-11-01".to_string()),
                uploaded_by: Some("admin".to_string()),
                records: vec![AccountStatusRecord {
                    user_code: "SECRET-MCO-999".to_string(),
                    user_name: Some("Private Member Name".to_string()),
                    address: app.barangays_list.first().map(|b| b.name.clone()),
                    account_status: "DORMANT".to_string(),
                    last_payment_date: None,
                    expiration_date: None,
                    total_load_days: None,
                    payment_count: None,
                    days_since_last_payment: Some(95.0),
                    is_manual_override: false,
                    tag_remarks: None,
                    tagged_by: None,
                    tagged_at: None,
                    sheet_status: None,
                    updated_at: None,
                }],
            },
        );

        app.deliverables.push(DeliverableEvent {
            id: "EVT-TEST-1".to_string(),
            title: "Board Readiness Sync".to_string(),
            category: "Meeting".to_string(),
            color: "#006784".to_string(),
            start_date: "2026-11-22".to_string(),
            end_date: "2026-11-22".to_string(),
            is_all_day: false,
            start_time: "09:00".to_string(),
            end_time: "10:00".to_string(),
            status: "Pending".to_string(),
            ..Default::default()
        });
        app.deliverables.push(DeliverableEvent {
            id: "EVT-TEST-2".to_string(),
            title: "Weekly Field Coordination (MM/DD/YYYY)".to_string(),
            category: "Operations".to_string(),
            color: "#006784".to_string(),
            start_date: "11/20/2026".to_string(),
            end_date: "11/20/2026".to_string(),
            is_all_day: true,
            status: "Pending".to_string(),
            recurrence: RecurrenceRule {
                frequency: "weekly".to_string(),
                interval: 1,
                days_of_week: vec![5], // Friday (2026-11-20 & 2026-11-27)
                end_type: "never".to_string(),
                end_date: None,
                count: None,
            },
            ..Default::default()
        });

        app.assigned_tasks.push(AssignedTask {
            id: "TSK-SECRET-1".to_string(),
            group_id: None,
            title: "SECRETARY PRIVATE TASK DO NOT LEAK".to_string(),
            description: String::new(),
            due_date: "2026-11-21".to_string(),
            priority: "High".to_string(),
            assigned_to_user_id: "u-engr".to_string(),
            assigned_to_name: "Engineer".to_string(),
            assigned_by_user_id: "u-sec".to_string(),
            assigned_by_name: "Secretary".to_string(),
            status: "Pending".to_string(),
            personnel_remarks: "Private remarks".to_string(),
            created_at: "2026-11-19".to_string(),
            updated_at: "2026-11-19".to_string(),
            completed_at: None,
        });

        app.travel_requests.clear();
        app.travel_requests.push(TravelAllowanceRequest {
            id: "SBU-TA-DRAFT".to_string(),
            ta_id: "SBU-TA-DRAFT".to_string(),
            coordinator_id: "u-coord".to_string(),
            coordinator_username: "coord".to_string(),
            coordinator_name: "Coord".to_string(),
            personnel: "Coord".to_string(),
            destination: "Bansalan".to_string(),
            departure_date: "2026-11-25".to_string(),
            return_date: "2026-11-25".to_string(),
            purpose: "Draft".to_string(),
            grand_total: 9999.0,
            amount: 9999.0,
            status: "Draft".to_string(),
            ..Default::default()
        });
        app.travel_requests.push(TravelAllowanceRequest {
            id: "SBU-TA-LIVE".to_string(),
            ta_id: "SBU-TA-LIVE".to_string(),
            coordinator_id: "u-coord".to_string(),
            coordinator_username: "coord".to_string(),
            coordinator_name: "Coord".to_string(),
            personnel: "Coord".to_string(),
            destination: "Matanao".to_string(),
            departure_date: "2026-11-26".to_string(),
            return_date: "2026-11-26".to_string(),
            purpose: "Site inspection".to_string(),
            grand_total: 1900.0,
            amount: 1900.0,
            status: "For Approval".to_string(),
            ..Default::default()
        });

        app.institutional_pdfs.push(InstitutionalPdfDocument {
            id: "PDF-HL-1".to_string(),
            category: "highlights".to_string(),
            title: "Q4 Solar Milestone Brief".to_string(),
            reference_no: String::new(),
            date_issued: "2026-11-10".to_string(),
            original_filename: "brief.pdf".to_string(),
            stored_filename: "stored_brief.pdf".to_string(),
            file_size_bytes: 1024,
            content_type: "application/pdf".to_string(),
            uploaded_by_name: "Admin".to_string(),
            uploaded_by_username: "admin".to_string(),
            uploaded_at: "2026-11-10T09:00:00Z".to_string(),
        });
        app.institutional_pdfs.push(InstitutionalPdfDocument {
            id: "PDF-NEA-1".to_string(),
            category: "nea".to_string(),
            title: "Restricted NEA Filing".to_string(),
            reference_no: "NEA-001".to_string(),
            date_issued: "2026-11-12".to_string(),
            original_filename: "nea.pdf".to_string(),
            stored_filename: "stored_nea.pdf".to_string(),
            file_size_bytes: 2048,
            content_type: "application/pdf".to_string(),
            uploaded_by_name: "Admin".to_string(),
            uploaded_by_username: "admin".to_string(),
            uploaded_at: "2026-11-12T09:00:00Z".to_string(),
        });

        let admin_user = app.personnel_accounts.iter().find(|u| u.is_admin).unwrap().clone();
        let admin_summary = build_executive_summary(&app, &admin_user, today);

        let fin = admin_summary.financial.as_ref().unwrap();
        assert_eq!(fin.latest_period.as_deref(), Some("2026-10"));
        assert_eq!(fin.latest_net_surplus_actual, 1000.0);
        assert_eq!(fin.reconciled, Some(true));
        assert_eq!(fin.mtd_load_collection, 2500.0);
        // Monthly Performance chart contains ONLY monthly report periods (2026-09, 2026-10), never 2026-11 load-only month
        assert_eq!(fin.monthly_series.len(), 2);
        let lr = fin.load_remittance.as_ref().unwrap();
        assert_eq!(lr.total_amount, 2500.0);
        assert_eq!(lr.total_count, 1);
        assert_eq!(lr.trend_granularity, "day");
        assert_eq!(lr.trend_points.len(), 1);
        assert_eq!(lr.categories[0].category, "Load");
        assert_eq!(lr.categories[0].amount, 2500.0);

        let apv = admin_summary.approvals.as_ref().unwrap();
        assert_eq!(apv.pending_count, 1); // excludes SBU-TA-DRAFT!
        assert_eq!(apv.pending_total_amount, 1900.0);

        let inst = admin_summary.institutional.as_ref().unwrap();
        assert_eq!(inst.total_docs, 2);
        assert_eq!(inst.recent_pdfs[0].title, "Restricted NEA Filing");

        assert!(admin_summary.schedule.upcoming_events.iter().any(|e| e.title == "Board Readiness Sync"));
        assert!(admin_summary
            .schedule
            .upcoming_events
            .iter()
            .any(|e| e.title == "Weekly Field Coordination (MM/DD/YYYY)" && e.date == "2026-11-20"));
        assert!(admin_summary
            .schedule
            .upcoming_events
            .iter()
            .any(|e| e.title == "Weekly Field Coordination (MM/DD/YYYY)" && e.date == "2026-11-27"));

        // Verify omitted is_active in personnel_store.json defaults to true
        let omitted_active_json = r#"{"id":"u-no-active","name":"No Active Field","username":"no.active","password":"","personnel_type":"Staff","contact":"","allowed_subtabs":["overview"],"is_admin":false,"created_at":"2026-11-01"}"#;
        let parsed_record: StoredPersonnelRecord = serde_json::from_str(omitted_active_json).unwrap();
        assert!(parsed_record.is_active);
        let serialized_admin = serde_json::to_string(&admin_summary).unwrap();
        assert!(!serialized_admin.contains("SECRET-MCO-999"));
        assert!(!serialized_admin.contains("Private Member Name"));
        assert!(!serialized_admin.contains("SECRETARY PRIVATE TASK DO NOT LEAK"));

        // Restricted user: overview + inst-highlights ONLY
        let restricted_user = PersonnelAccount {
            id: "u-exec-limited".to_string(),
            name: "Limited Exec".to_string(),
            username: "limited.exec".to_string(),
            password: String::new(),
            has_password: false,
            personnel_type: "Executive".to_string(),
            contact: String::new(),
            allowed_subtabs: vec!["overview".to_string(), "inst-highlights".to_string()],
            is_admin: false,
            is_secretary: false,
            is_active: true,
            created_at: "2026-11-01".to_string(),
        };
        let limited_summary = build_executive_summary(&app, &restricted_user, today);
        assert!(limited_summary.financial.is_none());
        assert!(limited_summary.technical.is_none());
        assert!(limited_summary.approvals.is_none());
        let limited_inst = limited_summary.institutional.unwrap();
        assert_eq!(limited_inst.total_docs, 1);
        assert_eq!(limited_inst.recent_pdfs.len(), 1);
        assert_eq!(limited_inst.recent_pdfs[0].title, "Q4 Solar Milestone Brief");
        assert!(!limited_summary.schedule.upcoming_events.is_empty());
    }

    #[tokio::test]
    async fn sqlite_initial_import_and_full_state_hydration_roundtrip() {
        let pool = db::open_sqlite_in_memory()
            .await
            .expect("in-memory sqlite pool should open and migrate");

        let mut source = seed_data();
        source.service_memos.push(ServiceMemo {
            id: "SM-SQL-1".to_string(),
            memo_number: "SBU-2026-001".to_string(),
            memo_type: "dasureco".to_string(),
            title: "Feeder 3 Meter Inspection".to_string(),
            incident_description: "Inspect feeder meters".to_string(),
            assigned_personnel: vec!["Engr. Test".to_string()],
            project_batch: source
                .project_batches
                .first()
                .map(|b| b.name.clone())
                .unwrap_or_else(|| "Batch 1".to_string()),
            barangays: vec!["poblacion".to_string()],
            nature_of_request: vec!["Inspection".to_string()],
            priority: "High".to_string(),
            units_for_inspection: 1,
            date_created: "2026-11-15".to_string(),
            date_attended: Some("2026-11-16".to_string()),
            status: "Attended".to_string(),
            findings_operational: 1,
            findings_tampered: 0,
            findings_battery_replacement: 0,
            findings_unit_replacement: 0,
            findings_fire_damaged: 0,
            findings_other: 0,
            findings_notes: Some("Replaced meter seal".to_string()),
            contractor_fee: Some(500.0),
            contractor_receipt_no: Some("OR-123".to_string()),
            is_paid: Some(true),
            proof_photos: vec![],
            unit_findings: vec![UnitFinding {
                id: "UF-1".to_string(),
                finding_category: "operational".to_string(),
                owner_name: "Juan Dela Cruz".to_string(),
                item_inspected: "System Unit".to_string(),
                item_other_specify: None,
                serial_number: "SN-0102-3344".to_string(),
                location: "Poblacion".to_string(),
                proof_photos: vec![ProofPhoto {
                    id: "PH-1".to_string(),
                    label: "After repair".to_string(),
                    photo_url: "data:image/png;base64,iVBORw0KGgo=".to_string(),
                    timestamp: "2026-11-16T10:00:00Z".to_string(),
                }],
                remarks: "OK".to_string(),
                recorded_by: Some("Engr. Test".to_string()),
                recorded_at: "2026-11-16T10:00:00Z".to_string(),
                inspection_date: Some("2026-11-16".to_string()),
            }],
        });

        source.account_status_snapshots.insert(
            "2026-11".to_string(),
            AccountStatusSnapshot {
                period: "2026-11".to_string(),
                file_name: Some("accounts_nov.xlsx".to_string()),
                uploaded_at: Some("2026-11-16T09:00:00Z".to_string()),
                uploaded_by: Some("Admin".to_string()),
                records: vec![
                    AccountStatusRecord {
                        user_code: "MCO-1001".to_string(),
                        user_name: Some("Maria Santos".to_string()),
                        address: Some("Poblacion, Digos City".to_string()),
                        account_status: "ACTIVE".to_string(),
                        last_payment_date: Some("2026-11-10".to_string()),
                        expiration_date: Some("2026-12-10".to_string()),
                        total_load_days: Some(30.0),
                        payment_count: Some(4.0),
                        days_since_last_payment: Some(6.0),
                        is_manual_override: false,
                        tag_remarks: None,
                        tagged_by: None,
                        tagged_at: None,
                        sheet_status: Some("ACTIVE".to_string()),
                        updated_at: Some("2026-11-16T09:00:00Z".to_string()),
                    },
                    AccountStatusRecord {
                        user_code: "MCO-1002".to_string(),
                        user_name: Some("Pedro Reyes".to_string()),
                        address: Some("Zone 1, Digos City".to_string()),
                        account_status: "DORMANT".to_string(),
                        last_payment_date: None,
                        expiration_date: None,
                        total_load_days: Some(0.0),
                        payment_count: Some(0.0),
                        days_since_last_payment: Some(120.0),
                        is_manual_override: true,
                        tag_remarks: Some("Verified vacant".to_string()),
                        tagged_by: Some("Tech 1".to_string()),
                        tagged_at: Some("2026-11-16T09:05:00Z".to_string()),
                        sheet_status: Some("EXPIRED".to_string()),
                        updated_at: Some("2026-11-16T09:05:00Z".to_string()),
                    },
                ],
            },
        );

        source.load_collections.push(LoadCollectionRecord {
            id: "LC-SQL-1".to_string(),
            ref_no: "LC-2026-0001".to_string(),
            project_batch: "Batch 1".to_string(),
            barangay: "Poblacion".to_string(),
            agent_code: "AG-01".to_string(),
            date_paid: "2026-11-16".to_string(),
            si_number: "OR-888".to_string(),
            amount: 500.0,
            particulars: "Load".to_string(),
            remarks: "On time".to_string(),
            load_reference: "REF-888".to_string(),
            encoded_by: "Admin".to_string(),
            created_at: "2026-11-16T11:00:00Z".to_string(),
        });

        source.deliverables.push(DeliverableEvent {
            id: "DEL-SQL-1".to_string(),
            title: "Monthly Board Pack".to_string(),
            category: "Report".to_string(),
            color: "#3b82f6".to_string(),
            start_date: "2026-11-28".to_string(),
            end_date: "2026-11-28".to_string(),
            is_all_day: false,
            start_time: "09:00".to_string(),
            end_time: "10:00".to_string(),
            location: "Boardroom".to_string(),
            assigned_to: "Admin".to_string(),
            status: "Pending".to_string(),
            reminder: "1d".to_string(),
            description: "Prepare slides".to_string(),
            recurrence: RecurrenceRule {
                frequency: "monthly_day".to_string(),
                interval: 1,
                days_of_week: vec![],
                end_type: "on_date".to_string(),
                end_date: Some("2027-05-28".to_string()),
                count: None,
            },
            excluded_dates: vec![],
            completed_dates: vec![],
            created_by: "Admin".to_string(),
            created_at: "2026-11-16T11:30:00Z".to_string(),
            updated_at: "2026-11-16T11:30:00Z".to_string(),
        });
        source.deliverable_sequence_counters.insert(2026, 1);

        source.assigned_tasks.push(AssignedTask {
            id: "SBU-TSK-2026-0001".to_string(),
            group_id: None,
            title: "Audit Feeder 3".to_string(),
            description: "Follow up feeder seals".to_string(),
            assigned_to_user_id: "PERS-002".to_string(),
            assigned_to_name: "Tech 1".to_string(),
            assigned_by_user_id: "PERS-001".to_string(),
            assigned_by_name: "Admin".to_string(),
            due_date: "2026-11-22".to_string(),
            priority: "Medium".to_string(),
            status: "Pending".to_string(),
            personnel_remarks: String::new(),
            created_at: "2026-11-16T12:00:00Z".to_string(),
            updated_at: "2026-11-16T12:00:00Z".to_string(),
            completed_at: None,
        });
        source.assigned_task_sequence_counters.insert(2026, 1);

        source.institutional_pdfs.push(InstitutionalPdfDocument {
            id: "PDF-SQL-1".to_string(),
            category: "policy".to_string(),
            title: "Meter Sealing SOP".to_string(),
            reference_no: "SOP-2026-04".to_string(),
            date_issued: "2026-11-01".to_string(),
            original_filename: "sop.pdf".to_string(),
            stored_filename: "PDF-SQL-1_sop.pdf".to_string(),
            file_size_bytes: 4096,
            content_type: "application/pdf".to_string(),
            uploaded_by_name: "Admin".to_string(),
            uploaded_by_username: "admin".to_string(),
            uploaded_at: "2026-11-16T12:30:00Z".to_string(),
        });

        let expected_projects = source.projects.len();
        let expected_personnel = source.personnel_accounts.len();
        let expected_barangays = source.barangays_list.len();
        let expected_schedules = source.travel_schedules.len();
        let expected_requests = source.travel_requests.len();
        let expected_reports = source.monthly_reports.len();
        let expected_load_collections = source.load_collections.len();

        db::initialize_or_hydrate_state(&pool, &mut source)
            .await
            .expect("initial import into sqlite should succeed");
        assert!(source.db_pool.is_some());

        let mut hydrated = seed_data();
        hydrated.projects.clear();
        hydrated.service_memos.clear();
        hydrated.travel_schedules.clear();
        hydrated.travel_requests.clear();
        hydrated.barangay_visits.clear();
        hydrated.mco_accounts.clear();
        hydrated.personnel_accounts.clear();
        hydrated.personnel_types.clear();
        hydrated.project_batches.clear();
        hydrated.barangays_list.clear();
        hydrated.unit_movements.clear();
        hydrated.monthly_reports.clear();
        hydrated.load_collections.clear();
        hydrated.deliverables.clear();
        hydrated.assigned_tasks.clear();
        hydrated.institutional_pdfs.clear();
        hydrated.account_status_snapshots.clear();

        db::initialize_or_hydrate_state(&pool, &mut hydrated)
            .await
            .expect("second boot should hydrate directly from sqlite");

        assert_eq!(hydrated.projects.len(), expected_projects);
        assert_eq!(hydrated.personnel_accounts.len(), expected_personnel);
        assert_eq!(hydrated.barangays_list.len(), expected_barangays);
        assert_eq!(hydrated.travel_schedules.len(), expected_schedules);
        assert_eq!(hydrated.travel_requests.len(), expected_requests);
        assert_eq!(hydrated.monthly_reports.len(), expected_reports);
        assert_eq!(hydrated.service_memos.len(), 1);
        assert_eq!(hydrated.service_memos[0].unit_findings.len(), 1);
        assert_eq!(
            hydrated.service_memos[0].unit_findings[0].proof_photos[0].label,
            "After repair"
        );
        let nov = hydrated
            .account_status_snapshots
            .get("2026-11")
            .expect("2026-11 snapshot should hydrate");
        assert_eq!(nov.records.len(), 2);
        assert_eq!(nov.records[1].tag_remarks.as_deref(), Some("Verified vacant"));
        assert_eq!(hydrated.load_collections.len(), expected_load_collections);
        let lc_sql = hydrated
            .load_collections
            .iter()
            .find(|r| r.id == "LC-SQL-1")
            .expect("inserted load collection should hydrate");
        assert_eq!(lc_sql.amount, 500.0);
        assert_eq!(hydrated.deliverables.len(), 1);
        assert_eq!(hydrated.deliverables[0].recurrence.frequency, "monthly_day");
        assert_eq!(
            hydrated.deliverable_sequence_counters.get(&2026).copied(),
            Some(1)
        );
        assert_eq!(hydrated.assigned_tasks.len(), 1);
        assert_eq!(hydrated.assigned_tasks[0].id, "SBU-TSK-2026-0001");
        assert_eq!(hydrated.institutional_pdfs.len(), 1);
        assert_eq!(
            hydrated.institutional_pdfs[0].stored_filename,
            "PDF-SQL-1_sop.pdf"
        );
    }

    #[tokio::test]
    async fn sqlite_handler_mutations_and_targeted_account_status_ops() {
        let pool = db::open_sqlite_in_memory()
            .await
            .expect("in-memory sqlite pool should open and migrate");

        let mut initial = seed_data();
        initial.account_status_snapshots.insert(
            "2026-11".to_string(),
            AccountStatusSnapshot {
                period: "2026-11".to_string(),
                file_name: Some("nov.xlsx".to_string()),
                uploaded_at: Some("2026-11-16T08:00:00Z".to_string()),
                uploaded_by: Some("Admin".to_string()),
                records: vec![AccountStatusRecord {
                    user_code: "U-777".to_string(),
                    user_name: Some("Ana Lopez".to_string()),
                    address: Some("Poblacion, Digos City".to_string()),
                    account_status: "EXPIRED".to_string(),
                    last_payment_date: Some("2026-10-01".to_string()),
                    expiration_date: Some("2026-10-31".to_string()),
                    total_load_days: Some(30.0),
                    payment_count: Some(1.0),
                    days_since_last_payment: Some(46.0),
                    is_manual_override: false,
                    tag_remarks: None,
                    tagged_by: None,
                    tagged_at: None,
                    sheet_status: Some("EXPIRED".to_string()),
                    updated_at: None,
                }],
            },
        );
        db::initialize_or_hydrate_state(&pool, &mut initial)
            .await
            .expect("initial sqlite load should succeed");
        clear_json_store_paths(&mut initial);

        let admin_user = initial
            .personnel_accounts
            .iter()
            .find(|u| u.is_admin)
            .expect("admin user should exist")
            .clone();
        let state = Arc::new(RwLock::new(initial));

        let create_resp = create_project(
            State(state.clone()),
            AuthenticatedUser(admin_user.clone()),
            Json(CreateProjectPayload {
                name: "SQLite Persisted Solar Pump".to_string(),
                location: "Hagonoy".to_string(),
                capacity_kwp: 15.5,
                date_implemented: "2026-11-18".to_string(),
                batch: "Batch 1".to_string(),
                status: "Active".to_string(),
            }),
        )
        .await
        .into_response();
        assert_eq!(create_resp.status(), StatusCode::CREATED);

        let update_resp = update_account_status(
            State(state.clone()),
            AuthenticatedUser(admin_user.clone()),
            Path(("2026-11".to_string(), "U-777".to_string())),
            Json(UpdateAccountStatusPayload {
                account_status: "ACTIVE".to_string(),
                tag_remarks: Some("Verified active via SQLite handler".to_string()),
            }),
        )
        .await
        .into_response();
        assert_eq!(update_resp.status(), StatusCode::OK);

        let mut check_state = seed_data();
        db::hydrate_state_from_db(&pool, &mut check_state)
            .await
            .expect("rehydration should succeed");
        assert!(check_state
            .projects
            .iter()
            .any(|p| p.name == "SQLite Persisted Solar Pump"));
        let updated_rec = check_state
            .account_status_snapshots
            .get("2026-11")
            .and_then(|s| s.records.iter().find(|r| r.user_code == "U-777"))
            .expect("updated record should exist in SQLite");
        assert_eq!(updated_rec.account_status, "ACTIVE");
        assert!(updated_rec.is_manual_override);
        assert_eq!(
            updated_rec.tag_remarks.as_deref(),
            Some("Verified active via SQLite handler")
        );

        let mut del_headers = HeaderMap::new();
        del_headers.insert(
            HeaderName::from_static("x-admin-password"),
            HeaderValue::from_static("admin123"),
        );
        let delete_resp = delete_account_status_snapshot(
            State(state.clone()),
            AuthenticatedUser(admin_user),
            Path("2026-11".to_string()),
            del_headers,
            Bytes::new(),
        )
        .await
        .into_response();
        assert_eq!(delete_resp.status(), StatusCode::OK);

        let mut after_delete = seed_data();
        db::hydrate_state_from_db(&pool, &mut after_delete)
            .await
            .expect("rehydration after delete should succeed");
        assert!(!after_delete.account_status_snapshots.contains_key("2026-11"));
    }

    #[tokio::test]
    async fn account_status_export_endpoint_enforces_rbac_and_returns_xlsx() {
        let mut state_data = seed_data();
        state_data.account_status_snapshots.insert(
            "2026-11".to_string(),
            AccountStatusSnapshot {
                period: "2026-11".to_string(),
                file_name: Some("nov.xlsx".to_string()),
                uploaded_at: Some("2026-11-24T08:00:00Z".to_string()),
                uploaded_by: Some("Admin".to_string()),
                records: vec![AccountStatusRecord {
                    user_code: "U-900".to_string(),
                    user_name: Some("Maria Santos".to_string()),
                    address: Some("Caburan Big, Jose Abad Santos".to_string()),
                    account_status: "ACTIVE".to_string(),
                    last_payment_date: Some("2026-11-20".to_string()),
                    expiration_date: Some("2026-12-20".to_string()),
                    total_load_days: Some(30.0),
                    payment_count: Some(1.0),
                    days_since_last_payment: Some(4.0),
                    is_manual_override: false,
                    tag_remarks: None,
                    tagged_by: None,
                    tagged_at: None,
                    sheet_status: Some("ACTIVE".to_string()),
                    updated_at: None,
                }],
            },
        );
        let state = Arc::new(RwLock::new(state_data));

        // 1. Unauthorized role (missing tech-tagging) -> 403
        let mut no_perm_user = seed_data()
            .personnel_accounts
            .into_iter()
            .find(|u| !u.is_admin)
            .unwrap();
        no_perm_user.allowed_subtabs = vec!["fin-reports".to_string()];

        let forbidden_resp = export_account_status_excel(
            State(state.clone()),
            AuthenticatedUser(no_perm_user),
            Json(AccountStatusExportPayload {
                period: "2026-11".to_string(),
                status_filter: "ALL".to_string(),
                movement_filter: "ALL".to_string(),
                location_filter_label: "All Locations".to_string(),
                search_query: String::new(),
                rows: vec![(
                    "U-900".to_string(),
                    "Caburan Big".to_string(),
                    "Jose Abad Santos".to_string(),
                    "Unchanged".to_string(),
                )],
            }),
        )
        .await
        .into_response();
        assert_eq!(forbidden_resp.status(), StatusCode::FORBIDDEN);

        // 2. Authorized admin -> 200 OK with valid .xlsx bytes + Content-Disposition
        let admin_user = seed_data()
            .personnel_accounts
            .into_iter()
            .find(|u| u.is_admin)
            .unwrap();
        let ok_resp = export_account_status_excel(
            State(state),
            AuthenticatedUser(admin_user),
            Json(AccountStatusExportPayload {
                period: "2026-11".to_string(),
                status_filter: "ALL".to_string(),
                movement_filter: "ALL".to_string(),
                location_filter_label: "All Locations".to_string(),
                search_query: String::new(),
                rows: vec![(
                    "U-900".to_string(),
                    "Caburan Big".to_string(),
                    "Jose Abad Santos".to_string(),
                    "Unchanged".to_string(),
                )],
            }),
        )
        .await
        .into_response();
        assert_eq!(ok_resp.status(), StatusCode::OK);
        let cd = ok_resp
            .headers()
            .get(CONTENT_DISPOSITION)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("");
        assert!(cd.starts_with("attachment; filename=\"vw_account_status_2026-11_export_"));
        let body_bytes = axum::body::to_bytes(ok_resp.into_body(), 1024 * 1024)
            .await
            .unwrap();
        assert!(body_bytes.starts_with(b"PK\x03\x04"));
    }
}
