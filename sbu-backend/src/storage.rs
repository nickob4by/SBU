use axum::{http::StatusCode, Json};
use serde::Serialize;
use serde_json::json;
use std::collections::HashMap;
use std::fs::OpenOptions;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex as StdMutex, OnceLock};
use std::time::Duration;
use tokio::sync::Mutex as TokioMutex;

static TEMP_SEQ: AtomicU64 = AtomicU64::new(1);
static FILE_WRITE_LOCKS: OnceLock<StdMutex<HashMap<PathBuf, Arc<TokioMutex<()>>>>> = OnceLock::new();

pub fn resolve_data_dir() -> PathBuf {
    let dir = if let Ok(raw) = std::env::var("SBU_DATA_DIR") {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            PathBuf::from(trimmed)
        } else {
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("data")
        }
    } else {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("data")
    };
    if let Err(err) = std::fs::create_dir_all(&dir) {
        eprintln!(
            "[storage] Failed to ensure data directory '{}': {}",
            dir.display(),
            err
        );
    }
    dir
}

pub fn resolve_pdf_archives_dir() -> PathBuf {
    let dir = if let Ok(raw) = std::env::var("SBU_PDF_STORAGE_DIR") {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            PathBuf::from(trimmed)
        } else {
            PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("storage")
                .join("pdf_archives")
        }
    } else {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("storage")
            .join("pdf_archives")
    };
    if let Err(err) = std::fs::create_dir_all(&dir) {
        eprintln!(
            "[storage] Failed to ensure PDF archive directory '{}': {}",
            dir.display(),
            err
        );
    }
    dir
}

fn lock_for_path(path: &Path) -> Arc<TokioMutex<()>> {
    let locks = FILE_WRITE_LOCKS.get_or_init(|| StdMutex::new(HashMap::new()));
    let mut map = locks.lock().unwrap_or_else(|e| e.into_inner());
    map.entry(path.to_path_buf())
        .or_insert_with(|| Arc::new(TokioMutex::new(())))
        .clone()
}

fn is_transient_windows_lock_error(err: &std::io::Error) -> bool {
    if err.kind() == ErrorKind::PermissionDenied {
        return true;
    }
    matches!(err.raw_os_error(), Some(5) | Some(32) | Some(33))
}

fn unique_temp_path(target: &Path) -> PathBuf {
    let seq = TEMP_SEQ.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();
    let file_name = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("store.json");
    let tmp_name = format!("{}.tmp.{}.{}", file_name, pid, seq);
    match target.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join(tmp_name),
        _ => resolve_data_dir().join(tmp_name),
    }
}

pub fn atomic_write_bytes_sync(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = match path.parent() {
        Some(p) if !p.as_os_str().is_empty() => p.to_path_buf(),
        _ => resolve_data_dir(),
    };
    std::fs::create_dir_all(&parent).map_err(|err| {
        format!(
            "Failed to create data directory '{}': {}",
            parent.display(),
            err
        )
    })?;

    let tmp_path = unique_temp_path(path);
    let write_result = (|| -> std::io::Result<()> {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp_path)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);

        let mut last_err = None;
        for attempt in 0..6u64 {
            match std::fs::rename(&tmp_path, path) {
                Ok(()) => return Ok(()),
                Err(err) if is_transient_windows_lock_error(&err) && attempt < 5 => {
                    last_err = Some(err);
                    std::thread::sleep(Duration::from_millis(15 * (attempt + 1)));
                }
                Err(err) => return Err(err),
            }
        }
        Err(last_err.unwrap_or_else(|| {
            std::io::Error::new(ErrorKind::Other, "Atomic rename failed after retries")
        }))
    })();

    if let Err(err) = write_result {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!(
            "Failed atomic write to '{}': {}",
            path.display(),
            err
        ));
    }

    Ok(())
}

pub fn atomic_write_json_sync<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(value).map_err(|err| {
        format!(
            "Failed to serialize JSON for '{}': {}",
            path.display(),
            err
        )
    })?;
    atomic_write_bytes_sync(path, &bytes)
}

pub async fn atomic_write_bytes(path: &Path, bytes: Vec<u8>) -> Result<(), String> {
    let target_path = path.to_path_buf();
    let file_lock = lock_for_path(&target_path);
    let _guard = file_lock.lock().await;

    let result = tokio::task::spawn_blocking(move || atomic_write_bytes_sync(&target_path, &bytes))
        .await
        .map_err(|err| format!("Persistence background task failed: {}", err))?;

    if let Err(ref err) = result {
        eprintln!("[storage] {}", err);
    }
    result
}

pub async fn atomic_write_json<T>(path: &Path, value: &T) -> Result<(), String>
where
    T: Serialize + Clone + Send + 'static,
{
    let target_path = path.to_path_buf();
    let cloned_value = value.clone();
    let file_lock = lock_for_path(&target_path);
    let _guard = file_lock.lock().await;

    let result = tokio::task::spawn_blocking(move || atomic_write_json_sync(&target_path, &cloned_value))
        .await
        .map_err(|err| format!("Persistence background task failed: {}", err))?;

    if let Err(ref err) = result {
        eprintln!("[storage] {}", err);
    }
    result
}

pub fn persist_error_response(err: &str) -> (StatusCode, Json<serde_json::Value>) {
    eprintln!("[storage] Persistence failure propagated as 500: {}", err);
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({ "error": "Failed to persist changes safely. Please try again." })),
    )
}
