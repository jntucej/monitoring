use chrono::Utc;
use hmac::{Hmac, Mac};
use sha2::{Digest, Sha256};
use uuid::Uuid;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone)]
pub struct DeviceCredentials {
    pub device_code: String,
    pub device_secret: String,
}

pub fn sha256_hex(body: &[u8]) -> String {
    hex::encode(Sha256::digest(body))
}

/// Must match `src/lib/biometric/crypto.ts#canonicalDeviceRequest` exactly:
/// deviceCode \n METHOD \n pathname \n timestamp \n nonce \n sha256(body).
pub fn canonical_request(
    device_code: &str,
    method: &str,
    pathname: &str,
    timestamp: &str,
    nonce: &str,
    body: &[u8],
) -> String {
    format!(
        "{}\n{}\n{}\n{}\n{}\n{}",
        device_code,
        method.to_uppercase(),
        pathname,
        timestamp,
        nonce,
        sha256_hex(body)
    )
}

pub fn sign_request(
    secret: &str,
    device_code: &str,
    method: &str,
    pathname: &str,
    timestamp: &str,
    nonce: &str,
    body: &[u8],
) -> String {
    let canonical = canonical_request(device_code, method, pathname, timestamp, nonce, body);
    let mut mac =
        HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC accepts any key length");
    mac.update(canonical.as_bytes());
    hex::encode(mac.finalize().into_bytes())
}

/// Build signed headers for a single request. A fresh nonce is generated per
/// request so replay protection stays meaningful across retries.
pub fn signed_headers(
    creds: &DeviceCredentials,
    method: &str,
    pathname: &str,
    body: &[u8],
    timestamp: i64,
    nonce: &str,
) -> Vec<(String, String)> {
    let ts = timestamp.to_string();
    let signature = sign_request(
        &creds.device_secret,
        &creds.device_code,
        method,
        pathname,
        &ts,
        nonce,
        body,
    );
    vec![
        ("x-biometric-device".into(), creds.device_code.clone()),
        ("x-biometric-timestamp".into(), ts),
        ("x-biometric-nonce".into(), nonce.into()),
        ("x-biometric-signature".into(), signature),
    ]
}

pub fn new_nonce() -> String {
    Uuid::new_v4().simple().to_string()
}

pub fn now_timestamp() -> i64 {
    Utc::now().timestamp()
}
