//! Typed configuration loaded from env. Mirrors how compose passes
//! `POSTGRES_DB`, `POSTGRES_PASSWORD`, `GATE_APP_PASSWORD`, Redis URL, etc.
//!
//! Rule: source creds from the SAME `.env` the compose stack uses, never
//! commit them, and keep Rust's persistence isolated from AI persistence
//! (isolation rule 10).

use serde::{Deserialize, Serialize};

/// Configuration for the Rust core. All fields optional at parse time so the
/// app boots in test/dev without a full prod `.env`, but `validate()` enforces
/// presence for the production runtime.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Config {
    pub database_url: Option<String>,
    pub redis_url: Option<String>,
    /// HS256 signing secret for access tokens. Sourced from `.env`, never logged.
    pub jwt_secret: Option<String>,
    /// Raw key ring (`kid:secret,...`) used to VERIFY access tokens. Mirrors the
    /// TS `AUTH_JWT_SECRETS`; falls back to `AUTH_JWT_SECRET`. `None` ⇒ the core
    /// runs offline/ungated (tests/dev).
    #[serde(default)]
    pub auth_jwt_secrets: Option<String>,
    /// Port for the Axum server.
    pub http_port: u16,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            database_url: None,
            redis_url: None,
            jwt_secret: None,
            auth_jwt_secrets: None,
            http_port: 3011, // 3011 chosen to not collide with web:3000 / worker:3001
        }
    }
}

impl Config {
    /// Load from the environment. Missing prod-required fields are returned as
    /// `None` here; call `validate()` before starting the production runtime.
    pub fn from_env() -> Self {
        Self {
            database_url: std::env::var("DATABASE_URL").ok(),
            redis_url: std::env::var("REDIS_URL").ok(),
            jwt_secret: std::env::var("JWT_SECRET").ok(),
            auth_jwt_secrets: std::env::var("AUTH_JWT_SECRETS")
                .ok()
                .or_else(|| std::env::var("AUTH_JWT_SECRET").ok()),
            http_port: std::env::var("HTTP_PORT")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(3011),
        }
    }

    /// Enforce the production invariants. Returns the first missing item.
    pub fn validate(&self) -> Result<(), String> {
        if self.database_url.is_none() {
            return Err("DATABASE_URL is required in production".into());
        }
        if self.jwt_secret.is_none() {
            return Err("JWT_SECRET is required in production".into());
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_port_does_not_collide() {
        assert_eq!(Config::default().http_port, 3011);
    }

    #[test]
    fn validate_requires_db_and_jwt() {
        let c = Config::default();
        assert!(c.validate().is_err());
    }
}
