//! `gate-domain` — pure business rules and KPI math. No framework deps.
//!
//! Mirrors the current `src/server/services/{gates,scan}` + `repositories/`
//! semantics so the Rust core can be the authoritative control plane while the
//! existing Next.js app continues to serve until contract parity is proven.

pub mod attendance;
pub mod audit;
pub mod device;
pub mod gate;
pub mod identity;
pub mod ids;
pub mod jobs;
pub mod kpi;
pub mod lockdown;
pub mod notification;
pub mod occupancy;
pub mod scan;
pub mod visitor;

/// Domain-level error. Framework-agnostic; `interfaces` maps it to HTTP.
#[derive(Debug, thiserror::Error)]
pub enum DomainError {
    #[error("gate not found: {0}")]
    GateNotFound(String),
    #[error("same-direction scan rejected: {0}")]
    SameDirectionRejected(String),
    #[error("invariant violation: {0}")]
    Invariant(String),
}
