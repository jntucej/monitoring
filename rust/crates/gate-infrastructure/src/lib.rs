//! `gate-infrastructure` — I/O boundary: Postgres (SQLx), Redis, JWT, config.
//!
//! Nothing here holds business rules; it only adapts the outside world to
//! typed domain types. Each source is an injectable trait so the interfaces
//! layer can run against an in-memory implementation offline and a real
//! Postgres implementation in production.

pub mod activity;
pub mod auth;
pub mod config;
pub mod db;
pub mod gates;
pub mod presence;
