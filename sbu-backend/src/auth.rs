use crate::AppState;
use crate::models::PersonnelAccount;
use argon2::{
    Argon2,
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString, rand_core::OsRng},
};
use axum::{
    Json,
    extract::FromRequestParts,
    http::{HeaderMap, StatusCode, request::Parts},
};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use std::{
    collections::HashMap,
    sync::{Arc, Mutex, OnceLock, RwLock},
};

type HmacSha256 = Hmac<Sha256>;

const TOKEN_TTL_SECS: i64 = 24 * 3600;
const RATE_LIMIT_WINDOW_SECS: i64 = 300;
const RATE_LIMIT_MAX_FAILED_ATTEMPTS: usize = 10;

static AUTH_SECRET: OnceLock<Vec<u8>> = OnceLock::new();

pub fn resolve_signing_secret(
    configured: Option<&str>,
    development: bool,
) -> Result<Vec<u8>, String> {
    if let Some(value) = configured {
        let secret = value.trim();
        let lower = secret.to_ascii_lowercase();
        let distinct = secret
            .bytes()
            .collect::<std::collections::HashSet<_>>()
            .len();
        if secret.len() < 32
            || distinct < 12
            || ["replace", "example", "change_me", "dev-only", "default"]
                .iter()
                .any(|word| lower.contains(word))
        {
            return Err("SBU_AUTH_SECRET must be a strong externally generated secret (at least 32 bytes), not a placeholder.".into());
        }
        return Ok(secret.as_bytes().to_vec());
    }
    if !development {
        return Err("SBU_AUTH_SECRET is required for production serving.".into());
    }
    let mut bytes = vec![0u8; 32];
    rand::RngCore::fill_bytes(&mut rand::thread_rng(), &mut bytes);
    Ok(bytes)
}

pub fn initialize_signing_secret() -> Result<(), String> {
    if AUTH_SECRET.get().is_none() {
        let configured = std::env::var("SBU_AUTH_SECRET").ok();
        let secret =
            resolve_signing_secret(configured.as_deref(), cfg!(debug_assertions) || cfg!(test))?;
        if configured.is_none() {
            eprintln!(
                "Development signing key is process-local; sessions expire on restart. Set an external SBU_AUTH_SECRET for stable sessions."
            );
        }
        let _ = AUTH_SECRET.set(secret);
    }
    Ok(())
}

pub fn auth_secret() -> &'static [u8] {
    initialize_signing_secret()
        .expect("Invalid authentication configuration; configure SBU_AUTH_SECRET.");
    AUTH_SECRET
        .get()
        .expect("Signing secret initialized")
        .as_slice()
}

#[cfg(test)]
mod secret_tests {
    use super::*;

    #[test]
    fn production_requires_an_external_nonplaceholder_secret() {
        assert!(resolve_signing_secret(None, false).is_err());
        assert!(resolve_signing_secret(Some(""), false).is_err());
        assert!(resolve_signing_secret(Some(&"x".repeat(64)), false).is_err());
        assert!(resolve_signing_secret(Some("REPLACE_WITH_64_CHAR_HEX_SECRET"), false).is_err());
        let key: String = (0..64)
            .map(|_| {
                rand::Rng::sample(&mut rand::thread_rng(), rand::distributions::Alphanumeric)
                    as char
            })
            .collect();
        assert_eq!(
            resolve_signing_secret(Some(&key), false).unwrap(),
            key.as_bytes()
        );
    }

    #[test]
    fn missing_development_secret_is_random_per_process_initialization() {
        let first = resolve_signing_secret(None, true).unwrap();
        let second = resolve_signing_secret(None, true).unwrap();
        assert_eq!(first.len(), 32);
        assert_ne!(first, second);
        assert!(resolve_signing_secret(Some("insecure"), true).is_err());
    }
}

pub fn is_argon2_hash(s: &str) -> bool {
    s.starts_with("$argon2")
}

pub fn hash_password(plain: &str) -> Result<String, String> {
    let salt = SaltString::generate(&mut OsRng);
    #[cfg(test)]
    let argon2 = {
        let params = argon2::Params::new(4096, 1, 1, None)
            .map_err(|e| format!("Invalid Argon2 test params: {}", e))?;
        Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params)
    };
    #[cfg(not(test))]
    let argon2 = Argon2::default();

    argon2
        .hash_password(plain.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| format!("Failed to hash password: {}", e))
}

pub fn verify_password_hash(plain: &str, stored_hash: &str) -> bool {
    if !is_argon2_hash(stored_hash) {
        return false;
    }
    let Ok(parsed) = PasswordHash::new(stored_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(plain.as_bytes(), &parsed)
        .is_ok()
}

pub fn validate_password_policy(
    raw: &str,
) -> Result<String, (StatusCode, Json<serde_json::Value>)> {
    let trimmed = raw.trim();
    if trimmed.chars().count() < 8 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "error": "WEAK_PASSWORD",
                "message": "Password must be at least 8 characters long."
            })),
        ));
    }
    Ok(trimmed.to_string())
}

const B64URL_ALPHABET: &[u8; 64] =
    b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

pub fn base64url_encode(input: &[u8]) -> String {
    let mut out = String::with_capacity((input.len() * 4).div_ceil(3));
    let mut i = 0;
    while i + 3 <= input.len() {
        let n = ((input[i] as u32) << 16) | ((input[i + 1] as u32) << 8) | (input[i + 2] as u32);
        out.push(B64URL_ALPHABET[((n >> 18) & 0x3F) as usize] as char);
        out.push(B64URL_ALPHABET[((n >> 12) & 0x3F) as usize] as char);
        out.push(B64URL_ALPHABET[((n >> 6) & 0x3F) as usize] as char);
        out.push(B64URL_ALPHABET[(n & 0x3F) as usize] as char);
        i += 3;
    }
    let rem = input.len() - i;
    if rem == 1 {
        let n = (input[i] as u32) << 16;
        out.push(B64URL_ALPHABET[((n >> 18) & 0x3F) as usize] as char);
        out.push(B64URL_ALPHABET[((n >> 12) & 0x3F) as usize] as char);
    } else if rem == 2 {
        let n = ((input[i] as u32) << 16) | ((input[i + 1] as u32) << 8);
        out.push(B64URL_ALPHABET[((n >> 18) & 0x3F) as usize] as char);
        out.push(B64URL_ALPHABET[((n >> 12) & 0x3F) as usize] as char);
        out.push(B64URL_ALPHABET[((n >> 6) & 0x3F) as usize] as char);
    }
    out
}

fn b64url_val(b: u8) -> Option<u32> {
    match b {
        b'A'..=b'Z' => Some((b - b'A') as u32),
        b'a'..=b'z' => Some((b - b'a' + 26) as u32),
        b'0'..=b'9' => Some((b - b'0' + 52) as u32),
        b'-' => Some(62),
        b'_' => Some(63),
        _ => None,
    }
}

pub fn base64url_decode(input: &str) -> Result<Vec<u8>, &'static str> {
    let bytes = input.as_bytes();
    if bytes.is_empty() || bytes.len() % 4 == 1 {
        return Err("Invalid base64url length");
    }
    let mut out = Vec::with_capacity((bytes.len() * 3) / 4);
    let mut i = 0;
    while i + 4 <= bytes.len() {
        let a = b64url_val(bytes[i]).ok_or("Invalid base64url character")?;
        let b = b64url_val(bytes[i + 1]).ok_or("Invalid base64url character")?;
        let c = b64url_val(bytes[i + 2]).ok_or("Invalid base64url character")?;
        let d = b64url_val(bytes[i + 3]).ok_or("Invalid base64url character")?;
        let n = (a << 18) | (b << 12) | (c << 6) | d;
        out.push(((n >> 16) & 0xFF) as u8);
        out.push(((n >> 8) & 0xFF) as u8);
        out.push((n & 0xFF) as u8);
        i += 4;
    }
    let rem = bytes.len() - i;
    if rem == 2 {
        let a = b64url_val(bytes[i]).ok_or("Invalid base64url character")?;
        let b = b64url_val(bytes[i + 1]).ok_or("Invalid base64url character")?;
        let n = (a << 18) | (b << 12);
        out.push(((n >> 16) & 0xFF) as u8);
    } else if rem == 3 {
        let a = b64url_val(bytes[i]).ok_or("Invalid base64url character")?;
        let b = b64url_val(bytes[i + 1]).ok_or("Invalid base64url character")?;
        let c = b64url_val(bytes[i + 2]).ok_or("Invalid base64url character")?;
        let n = (a << 18) | (b << 12) | (c << 6);
        out.push(((n >> 16) & 0xFF) as u8);
        out.push(((n >> 8) & 0xFF) as u8);
    }
    Ok(out)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TokenClaims {
    pub sub: String,
    pub username: String,
    pub exp: i64,
}

pub fn issue_session_token_with_exp(user_id: &str, username: &str, exp: i64) -> String {
    let claims = TokenClaims {
        sub: user_id.to_string(),
        username: username.to_string(),
        exp,
    };
    let payload_json = serde_json::to_vec(&claims).unwrap_or_default();
    let payload_b64 = base64url_encode(&payload_json);
    let mut mac = HmacSha256::new_from_slice(auth_secret()).expect("HMAC accepts keys of any size");
    mac.update(payload_b64.as_bytes());
    let sig_hex = hex::encode(mac.finalize().into_bytes());
    format!("{}.{}", payload_b64, sig_hex)
}

pub fn issue_session_token(user_id: &str, username: &str) -> String {
    let exp = chrono::Utc::now().timestamp() + TOKEN_TTL_SECS;
    issue_session_token_with_exp(user_id, username, exp)
}

pub fn verify_session_token(token: &str) -> Result<TokenClaims, &'static str> {
    let trimmed = token.trim();
    let Some((payload_b64, sig_hex)) = trimmed.split_once('.') else {
        return Err("Malformed session token");
    };
    if payload_b64.is_empty() || sig_hex.is_empty() || sig_hex.contains('.') {
        return Err("Malformed session token");
    }

    let sig_bytes = hex::decode(sig_hex).map_err(|_| "Invalid token signature encoding")?;
    let mut mac = HmacSha256::new_from_slice(auth_secret()).expect("HMAC accepts keys of any size");
    mac.update(payload_b64.as_bytes());
    mac.verify_slice(&sig_bytes)
        .map_err(|_| "Invalid session token signature")?;

    let payload_bytes = base64url_decode(payload_b64)?;
    let claims: TokenClaims =
        serde_json::from_slice(&payload_bytes).map_err(|_| "Invalid session token claims")?;

    if claims.exp <= chrono::Utc::now().timestamp() {
        return Err("Session token has expired");
    }

    Ok(claims)
}

#[derive(Clone, Default)]
pub struct AuthRateLimiter(Arc<Mutex<HashMap<String, Vec<i64>>>>);

impl AuthRateLimiter {
    pub fn extract_client_ip(headers: &HeaderMap) -> String {
        if let Some(ip) = headers
            .get("cf-connecting-ip")
            .and_then(|v| v.to_str().ok())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return ip.to_string();
        }
        if let Some(xff) = headers
            .get("x-forwarded-for")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.split(',').next())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return xff.to_string();
        }
        if let Some(ip) = headers
            .get("x-real-ip")
            .and_then(|v| v.to_str().ok())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return ip.to_string();
        }
        "local".to_string()
    }

    pub fn check_allowed(&self, key: &str) -> Result<(), (StatusCode, Json<serde_json::Value>)> {
        let now = chrono::Utc::now().timestamp();
        let cutoff = now - RATE_LIMIT_WINDOW_SECS;
        let mut map = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(entries) = map.get_mut(key) {
            entries.retain(|&ts| ts > cutoff);
            if entries.len() >= RATE_LIMIT_MAX_FAILED_ATTEMPTS {
                return Err((
                    StatusCode::TOO_MANY_REQUESTS,
                    Json(serde_json::json!({
                        "error": "TOO_MANY_REQUESTS",
                        "message": "Too many failed password attempts. Please wait 5 minutes before trying again."
                    })),
                ));
            }
            if entries.is_empty() {
                map.remove(key);
            }
        }
        Ok(())
    }

    pub fn record_failure(&self, key: &str) {
        let now = chrono::Utc::now().timestamp();
        let cutoff = now - RATE_LIMIT_WINDOW_SECS;
        let mut map = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let entries = map.entry(key.to_string()).or_default();
        entries.retain(|&ts| ts > cutoff);
        entries.push(now);
    }

    pub fn clear(&self, key: &str) {
        let mut map = self.0.lock().unwrap_or_else(|e| e.into_inner());
        map.remove(key);
    }
}

#[derive(Debug, Clone)]
pub struct AuthenticatedUser(pub PersonnelAccount);

impl AuthenticatedUser {
    pub fn require_admin(
        &self,
    ) -> Result<&PersonnelAccount, (StatusCode, Json<serde_json::Value>)> {
        if self.0.is_admin {
            Ok(&self.0)
        } else {
            Err((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "Administrator privileges are required for this action."
                })),
            ))
        }
    }

    pub fn require_any_subtab(
        &self,
        allowed: &[&str],
    ) -> Result<&PersonnelAccount, (StatusCode, Json<serde_json::Value>)> {
        if self.0.is_admin
            || allowed
                .iter()
                .any(|req| self.0.allowed_subtabs.iter().any(|s| s == req))
        {
            Ok(&self.0)
        } else {
            Err((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "You do not have permission to access this module."
                })),
            ))
        }
    }

    pub fn require_subtab_pair(
        &self,
        view_tab: &str,
        edit_tab: &str,
    ) -> Result<&PersonnelAccount, (StatusCode, Json<serde_json::Value>)> {
        if self.0.is_admin
            || (self.0.allowed_subtabs.iter().any(|s| s == view_tab)
                && self.0.allowed_subtabs.iter().any(|s| s == edit_tab))
        {
            Ok(&self.0)
        } else {
            Err((
                StatusCode::FORBIDDEN,
                Json(serde_json::json!({
                    "error": "FORBIDDEN",
                    "message": "Your account has View-Only or insufficient permission for this action."
                })),
            ))
        }
    }
}

impl FromRequestParts<Arc<RwLock<AppState>>> for AuthenticatedUser {
    type Rejection = (StatusCode, Json<serde_json::Value>);

    async fn from_request_parts(
        parts: &mut Parts,
        state: &Arc<RwLock<AppState>>,
    ) -> Result<Self, Self::Rejection> {
        let unauthorized = |msg: &str| {
            (
                StatusCode::UNAUTHORIZED,
                Json(serde_json::json!({
                    "error": "UNAUTHORIZED",
                    "message": msg
                })),
            )
        };

        let Some(auth_header) = parts
            .headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
        else {
            return Err(unauthorized("Authentication token is required."));
        };

        let trimmed = auth_header.trim();
        let token = if trimmed.len() > 7 && trimmed[..7].eq_ignore_ascii_case("bearer ") {
            trimmed[7..].trim()
        } else {
            return Err(unauthorized("Authorization header must use Bearer scheme."));
        };

        let claims = verify_session_token(token)
            .map_err(|_| unauthorized("Invalid or expired session token."))?;

        let app = state.read().unwrap_or_else(|e| e.into_inner());
        let Some(user) = app.personnel_accounts.iter().find(|u| {
            u.id == claims.sub && u.username.eq_ignore_ascii_case(&claims.username) && u.is_active
        }) else {
            return Err(unauthorized("Account not found or deactivated."));
        };

        Ok(AuthenticatedUser(user.clone()))
    }
}
