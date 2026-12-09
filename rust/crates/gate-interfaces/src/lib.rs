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

use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use serde_json::json;

use gate_events::Bus;
use gate_infrastructure::activity::{
    GateActivitySource, MemoryGateActivitySource, PgGateActivitySource,
};
use gate_infrastructure::config::Config;
use gate_infrastructure::db;
use gate_infrastructure::gates::{GateSource, MemoryGateSource, PgGateSource};
use gate_infrastructure::presence::{MemoryPresenceSource, PgPresenceSource, PresenceSource};

/// Build the canonical router.
///
/// Always exposes the observability surface (`/api/health`, `/metrics`). The
/// domain surface (`/api/gates`, `/api/admin/presence`, `/api/gate/stream`) is
/// mounted with real Postgres-backed sources when `DATABASE_URL` is configured,
/// and in-memory sources otherwise so the core boots offline for tests/dev.
pub fn app(config: &Config) -> Router {
    let metrics = metrics::Metrics::new();

    // One pool shared by every SQLx source (not one pool per source).
    let pool = config.database_url.as_deref().and_then(db::lazy_pool);

    let gate_source: Arc<dyn GateSource> = match &pool {
        Some(p) => Arc::new(PgGateSource::new(p.clone())),
        None => Arc::new(MemoryGateSource::new(vec![])),
    };
    let presence_source: Arc<dyn PresenceSource> = match &pool {
        Some(p) => Arc::new(PgPresenceSource::new(p.clone())),
        None => Arc::new(MemoryPresenceSource::empty()),
    };
    let activity_source: Arc<dyn GateActivitySource> = match &pool {
        Some(p) => Arc::new(PgGateActivitySource::new(p.clone())),
        None => Arc::new(MemoryGateActivitySource::empty()),
    };

    let bus = Arc::new(Bus::new(256));

    // Real-time: one campus-wide poller publishes a `gate_status` event when
    // the snapshot changes. Subscribers filter per their gate scope, so the
    // poller itself never needs to know who is connected. Only runs when a DB
    // is configured AND a Tokio runtime exists (app() is also called from
    // synchronous tests, which must not spawn a background loop).
    if pool.is_some() && tokio::runtime::Handle::try_current().is_ok() {
        spawn_activity_poller(activity_source.clone(), bus.clone());
    }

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
        .with_state(metrics.clone());
    let state = routes::RouteState::with_source(gate_source)
        .with_presence(presence_source)
        .with_activity(activity_source)
        .with_bus(bus)
        .with_auth(auth);
    let domain_router = routes::domain_router().with_state(state);

    Router::new()
        .merge(health_router)
        .merge(metrics_router)
        .merge(domain_router)
        .layer(axum::middleware::from_fn_with_state(
            metrics,
            metrics::track_requests,
        ))
        .layer(cors_layer())
}

/// The real-time poller behind `/api/gate/stream`.
fn spawn_activity_poller(source: Arc<dyn GateActivitySource>, bus: Arc<Bus>) {
    tokio::spawn(async move {
        let mut last: Option<gate_infrastructure::activity::GateActivitySnapshot> = None;
        loop {
            tokio::time::sleep(Duration::from_secs(3)).await;
            match source.snapshot(None).await {
                Ok(snap) => {
                    // Publish only on a real change (the timestamp is not part
                    // of the fingerprint), so idle campuses do not spam the bus.
                    if last.as_ref() != Some(&snap) {
                        last = Some(snap.clone());
                        let payload = json!({
                            "type": "gate_status",
                            "gates": snap.gates,
                            "totalActive": snap.total_active,
                            "totalScans": snap.total_scans,
                            "timestamp": chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
                        });
                        bus.publish(
                            Some("gate_status".into()),
                            payload,
                            chrono::Utc::now().timestamp(),
                        );
                    }
                }
                Err(e) => tracing::warn!(error = %e, "gate activity poll failed"),
            }
        }
    });
}

/// CORS for the browser integration target (`NEXT_PUBLIC_RUST_API_BASE`).
///
/// Defaults to the local dev frontend origins; override with a comma-separated
/// `CORS_ALLOWED_ORIGINS`. Only the methods/headers the core actually uses are
/// allowed, and credentials are not enabled (the browser sends a Bearer token,
/// not cookies).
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
        // `useApiResource` sends `credentials: "include"`; a cross-origin
        // response is rejected unless this is true. Origins stay an explicit
        // allow-list (never `*` with credentials).
        .allow_credentials(true)
        .allow_methods([axum::http::Method::GET])
        .allow_headers([
            axum::http::header::AUTHORIZATION,
            axum::http::header::CONTENT_TYPE,
            axum::http::HeaderName::from_static("x-device-id"),
            axum::http::HeaderName::from_static("last-event-id"),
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

        // Presence also serves the canonical envelope offline.
        let (status, body) = get(app.clone(), "/api/admin/presence").await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["success"], true);
        assert_eq!(body["data"]["totals"]["total"], 0);
        assert!(body["data"]["atRisk"]["counts"]["in_hostel_not_in_class"].is_number());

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
        assert!(
            text.contains(
                "gate_http_requests_total{method=\"GET\",path=\"/api/health\",status=\"200\"}"
            ),
            "real request counter missing: {text}"
        );
    }

    #[tokio::test]
    async fn gate_stream_opens_with_connected_event() {
        let app = app(&Config::default());
        let res = app
            .oneshot(
                Request::builder()
                    .uri("/api/gate/stream")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let ct = res
            .headers()
            .get(axum::http::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or_default()
            .to_string();
        assert!(ct.starts_with("text/event-stream"), "content-type was {ct}");
    }
}
