//! Readiness/liveness probe. Observability: Caddy /status and Prometheus
//! scrape target; mirrors the Next.js `/api/health` endpoint so the proxy can
//! health-check the Rust core without coupling to Next.js.

use axum::http::StatusCode;
use axum::Json;
use serde_json::json;

pub async fn health() -> (StatusCode, Json<serde_json::Value>) {
    (
        StatusCode::OK,
        Json(json!({
            "status": "ok",
            "service": "gate-rust-core",
            "version": env!("CARGO_PKG_VERSION"),
        })),
    )
}
