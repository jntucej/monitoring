//! The security request chain (HTTP layer). Mirrors `withApiChain`:
//!
//!   Bearer token → JWT verify (key ring) → device binding → RBAC decision
//!
//! Rate-limit + CSRF + body-validation (steps 9–11 of the chain) land in U4
//! when Redis + Zod-equivalent validation are wired. This module provides the
//! authenticated-principal extractor + a helper to mount the chain on a route.
//!
//! Rule 12: this is the authoritative server-side gate. The frontend never
//! substitutes for it.

use axum::http::StatusCode;

use gate_infrastructure::auth::{self, KeyEntry};

/// Authenticated principal, extracted once per request.
#[derive(Clone, Debug)]
pub struct RequestAuth {
    pub user_id: String,
    pub role: String,
    /// Device binding held (kiosk = false).
    pub bound_device: bool,
}

impl RequestAuth {
    /// Build from a verified token.
    pub fn from_token(t: &auth::VerifiedToken) -> Self {
        Self {
            user_id: t.user_id().to_string(),
            role: t.role().to_string(),
            bound_device: t.has_device_binding(),
        }
    }
}

/// Configuration for the chain: the key ring + a clock (real now in prod,
/// fixed in tests).
#[derive(Clone)]
pub struct ChainConfig {
    pub key_ring: Vec<KeyEntry>,
    /// Device id presented with the request (from the `X-Device-Id` header in
    /// the current model; the Rust proxy normalizes it).
    pub present_device: Option<String>,
    /// If set, use this fixed clock (unix secs) for expiry checks instead of
    /// the system time. Production leaves it `None`.
    pub fixed_clock: Option<i64>,
}

impl ChainConfig {
    pub fn verify(&self, token: &str) -> Result<RequestAuth, StatusCode> {
        // Production clock: current unix seconds; tests may pin it.
        let now = self.fixed_clock.unwrap_or_else(|| {
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs() as i64)
                .unwrap_or(0)
        });
        match auth::verify_access_token(token, &self.key_ring, now) {
            Ok(v) => {
                if auth::check_device_binding(&v, self.present_device.as_deref()) {
                    Ok(RequestAuth::from_token(&v))
                } else {
                    Err(StatusCode::UNAUTHORIZED)
                }
            }
            Err(_) => Err(StatusCode::UNAUTHORIZED),
        }
    }

    /// Verify with the device id presented on THIS request (overrides the
    /// config default). Used by the per-request auth check in route handlers.
    pub fn verify_with_device(
        &self,
        token: &str,
        present_device: Option<&str>,
    ) -> Result<RequestAuth, StatusCode> {
        let mut cfg = self.clone();
        cfg.present_device = present_device.map(|s| s.to_string());
        cfg.verify(token)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "test-secret-key-0123456789abcdef0123";

    #[test]
    fn chain_verifies_valid_token() {
        let cfg = ChainConfig {
            key_ring: auth::parse_key_ring(&format!("auth-v1:{SECRET}")).unwrap(),
            present_device: Some("dev-1".into()),
            fixed_clock: Some(1500),
        };
        let tok = auth::sign_access_token(
            "auth-v1",
            SECRET.as_bytes(),
            "u1",
            "operator",
            Some("dev-1"),
            3600,
            1000,
        )
        .unwrap();
        let ra = cfg.verify(&tok).unwrap();
        assert_eq!(ra.user_id, "u1");
        assert_eq!(ra.role, "operator");
        assert!(ra.bound_device);
    }

    #[test]
    fn chain_rejects_bad_device() {
        let cfg = ChainConfig {
            key_ring: auth::parse_key_ring(&format!("auth-v1:{SECRET}")).unwrap(),
            present_device: Some("dev-2".into()),
            fixed_clock: Some(1500),
        };
        let tok = auth::sign_access_token(
            "auth-v1",
            SECRET.as_bytes(),
            "u1",
            "operator",
            Some("dev-1"),
            3600,
            1000,
        )
        .unwrap();
        assert!(cfg.verify(&tok).is_err());
    }

    #[test]
    fn chain_rejects_malformed_token() {
        let cfg = ChainConfig {
            key_ring: auth::parse_key_ring(&format!("auth-v1:{SECRET}")).unwrap(),
            present_device: None,
            fixed_clock: Some(1500),
        };
        assert!(cfg.verify("not-a-jwt").is_err());
    }
}
