//! Scan recording + same-direction guard.
//!
//! Mirrors `src/server/services/scan/{record,same-direction-guard}.ts`.
//! A scan is a physical gate-sensor event: (gate, student, direction, time).
//! The same-direction guard rejects a second same-direction scan within a
//! window without an opposite scan in between (prevents double-entry bugs).

use serde::{Deserialize, Serialize};

use super::gate::{Direction, GatePassStatus};
use super::DomainError;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanEvent {
    pub gate_id: u64,
    pub student_id: u64,
    pub direction: Direction,
    pub at: i64,
}

/// Result of a scan against a student's current gate state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ScanDecision {
    /// First/legit scan: record a pass.
    RecordPass,
    /// Same-direction within the guard window with no intervening opposite scan.
    Rejected,
}

/// Decide whether a scan should produce a pass, given the last known direction
/// of the student at this gate and whether it is within the guard window.
///
/// Pure + deterministic so it is unit-testable without a DB.
pub fn same_direction_guard(
    last_direction: Option<Direction>,
    last_within_window: bool,
    incoming: Direction,
) -> Result<ScanDecision, DomainError> {
    match (last_direction, last_within_window) {
        // No prior scan at this gate → record.
        (None, _) => Ok(ScanDecision::RecordPass),
        // Opposite direction since last scan → the student crossed; record.
        (Some(d), false) if d != incoming => Ok(ScanDecision::RecordPass),
        // Same direction, within window, no opposite scan → reject.
        (Some(d), true) if d == incoming => Ok(ScanDecision::Rejected),
        // Same direction but the window lapsed → treat as stale, record.
        (Some(_), _) => Ok(ScanDecision::RecordPass),
    }
}

/// A recorded pass derived from an accepted scan.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecordedScan {
    pub pass: super::gate::GatePass,
    pub status: GatePassStatus,
}
