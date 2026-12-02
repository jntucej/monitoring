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

/// Build the canonical router. In U0/U1 it exposes the health + /metrics
/// observability surface; domain routes are added unit-by-unit (U4+).
/// `config` is threaded through so middleware (authz, rate-limit, audit) can be
/// mounted here in later units without re-plumbing the router shape.
pub fn app(config: &Config) -> Router {
    let metrics = metrics::Metrics::new();
    let _ = config; // config consumed by middleware in U1+; kept explicit for shape
    Router::new()
        .route("/api/health", axum::routing::get(health::health))
        .route("/metrics", axum::routing::get(metrics::metrics))
        .with_state(metrics)
}
