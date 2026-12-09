//! `gate-interfaces` — the HTTP boundary: Axum routes, error mapping, probes.
//!
//! This is the ONLY crate that knows Axum/HTTP. It translates between the web
//! contract (the stable /api/* surface) and the framework-free application
//! layer. Rule: business logic never lives here.

pub mod chain;
pub mod device;
pub mod error;
pub mod health;
pub mod identity;
pub mod metrics;
pub mod routes;
pub mod visitor;

use axum::Router;
use gate_infrastructure::config::Config;
use gate_infrastructure::gates::{GateSource, PgGateSource};

/// Build the canonical router.
///
/// Always exposes the observability surface (`/api/health`, `/metrics`). The
/// domain surface (`/api/gates`) is mounted with a real Postgres-backed source
/// when `DATABASE_URL` is configured, and an empty in-memory source otherwise
/// so the core boots offline for tests/dev. Each sub-router is fully stated to
/// `()`, then merged, so a single `Router` is returned.
pub fn app(config: &Config) -> Router {
    let metrics = metrics::Metrics::new();

    let gate_source: std::sync::Arc<dyn GateSource> = match &config.database_url {
        Some(url) => match PgGateSource::from_url(url) {
            Some(pg) => std::sync::Arc::new(pg),
            None => std::sync::Arc::new(
                gate_infrastructure::gates::MemoryGateSource::new(vec![]),
            ),
        },
        None => std::sync::Arc::new(gate_infrastructure::gates::MemoryGateSource::new(vec![])),
    };

    // Build the auth chain when a key ring is configured; otherwise the domain
    // routes stay ungated for offline/test use.
    let auth = config
        .auth_jwt_secrets
        .as_deref()
        .and_then(|raw| gate_infrastructure::auth::parse_key_ring(raw).ok())
        .map(|key_ring| chain::ChainConfig {
            key_ring,
            present_device: None,
            fixed_clock: None,
        });

    let health_router = Router::new().route("/api/health", axum::routing::get(health::health));
    let metrics_router = Router::new()
        .route("/metrics", axum::routing::get(metrics::metrics))
        .with_state(metrics);
    let gates_router = routes::domain_router()
        .with_state(routes::RouteState::with_source(gate_source).with_auth(auth));

    Router::new()
        .merge(health_router)
        .merge(metrics_router)
        .merge(gates_router)
        .layer(cors_layer())
}

/// CORS for the browser integration target (`NEXT_PUBLIC_RUST_API_BASE`).
///
/// Defaults to the local dev frontend origins; override with a comma-separated
/// `CORS_ALLOWED_ORIGINS`. Only the methods/headers the core actually uses are
/// allowed, and credentials are not enabled.
fn cors_layer() -> tower_http::cors::CorsLayer {
    use axum::http::HeaderValue;
    use tower_http::cors::{AllowOrigin, CorsLayer};

    let raw = std::env::var("CORS_ALLOWED_ORIGINS").unwrap_or_default();
    let origins: Vec<HeaderValue> = raw
        .split(',')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .filter_map(|s| s.parse::<HeaderValue>().ok())
        .collect();

    let origins = if origins.is_empty() {
        vec![
            HeaderValue::from_static("http://localhost:3000"),
            HeaderValue::from_static("http://127.0.0.1:3000"),
        ]
    } else {
        origins
    };

    CorsLayer::new()
        .allow_origin(AllowOrigin::list(origins))
        .allow_methods([axum::http::Method::GET])
        .allow_headers([
            axum::http::header::AUTHORIZATION,
            axum::http::header::CONTENT_TYPE,
            axum::http::HeaderName::from_static("x-device-id"),
        ])
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    async fn get(app: Router, uri: &str) -> (StatusCode, serde_json::Value) {
        let res = app
            .oneshot(Request::builder().uri(uri).body(Body::empty()).unwrap())
            .await
            .unwrap();
        let status = res.status();
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let json = serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null);
        (status, json)
    }

    #[tokio::test]
    async fn merged_app_serves_health_gates_and_metrics() {
        let app = app(&Config::default());

        let (status, body) = get(app.clone(), "/api/health").await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["status"], "ok");

        // Offline (no DATABASE_URL) → empty in-memory gate source, canonical shape.
        let (status, body) = get(app.clone(), "/api/gates").await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["success"], true);
        assert_eq!(body["data"].as_array().map(|a| a.len()), Some(0));

        // Metrics is text, not JSON — assert via a direct request.
        let res = app
            .oneshot(
                Request::builder()
                    .uri("/metrics")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let text = String::from_utf8_lossy(&bytes);
        assert!(text.contains("gate-rust-core metrics"));
    }
}
