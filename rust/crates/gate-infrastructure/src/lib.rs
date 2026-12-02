//! `gate-infrastructure` — I/O boundary: Postgres (SQLx), Redis, JWT, config.
//!
//! Nothing here holds business rules; it only adapts the outside world to
//! typed domain types. Postgres/Redis are added in U4/U2 as queries land.

pub mod auth;
pub mod config;
pub mod gates;
