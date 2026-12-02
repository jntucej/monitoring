//! `gate-interfaces` — the HTTP boundary: Axum routes, error mapping, probes.
//!
//! This is the ONLY crate that knows Axum/HTTP. It translates between the web
//! contract (the stable /api/* surface) and the framework-free application
//! layer. Rule: business logic never lives here.

pub mod error;
pub mod health;

use axum::Router;

/// Build the canonical router. In U0 it only exposes the health probe;
/// domain routes are added unit-by-unit (U4+).
pub fn app() -> Router {
    Router::new().route("/api/health", axum::routing::get(health::health))
}
