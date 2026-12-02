//! Gate domain model. Mirrors `gate_passes` semantics (entry/exit, status).
//!
//! Kept minimal on purpose: the exact field set is finalized in U4 after we
//! read the real `gate_passes` schema. This skeleton documents the intent.

use serde::{Deserialize, Serialize};

/// A physical gate (door). One row per gate in the campus.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Entry,
    Exit,
}

/// A gate pass record (a student's entry/exit through a gate).
///
/// `status` mirrors the migration `20261011000006_gate_passes_expired_status`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GatePassStatus {
    Valid,
    Expired,
    Revoked,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GatePass {
    pub id: u64,
    pub student_id: u64,
    pub gate_id: u64,
    pub direction: Direction,
    pub status: GatePassStatus,
    pub issued_at: i64, // unix epoch seconds; matches Postgres timestamptz
}
