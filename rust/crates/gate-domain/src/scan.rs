//! Scan recording + same-direction guard.
//!
//! Mirrors the real `public.scans` schema (person_id, gate_id, direction
//! in/out/entry/exit, status, scan_time) + `src/server/services/scan/
//! {record,same-direction-guard}.ts`. A scan is a gate-sensor event.
//! The same-direction guard rejects a second same-direction scan within a
//! window without an intervening opposite scan (prevents double-entry bugs).
//!
//! Full pipeline parity (lockdown, geo, gate-schedule, occupancy, audit, SMS)
//! is a later unit (U4.1+). This module documents the guard rule
//! deterministically.

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Direction, matching `scans.direction` CHECK ('in','out','entry','exit').
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    #[serde(rename = "in")]
    In,
    #[serde(rename = "out")]
    Out,
}

/// A scan event (a gate-sensor reading).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScanEvent {
    pub person_id: u128,
    pub gate_id: u128,
    pub direction: Direction,
    pub at: i64, // unix epoch seconds
}

/// Result of evaluating a scan against the student's last direction at this gate.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ScanDecision {
    /// First/legit scan: record it.
    RecordScan,
    /// Same-direction within the guard window with no intervening opposite scan.
    Rejected,
}

/// Pure + deterministic guard.
pub fn same_direction_guard(
    last_direction: Option<Direction>,
    last_within_window: bool,
    incoming: Direction,
) -> Result<ScanDecision, DomainError> {
    match (last_direction, last_within_window) {
        (None, _) => Ok(ScanDecision::RecordScan),
        (Some(d), false) if d != incoming => Ok(ScanDecision::RecordScan),
        (Some(d), true) if d == incoming => Ok(ScanDecision::Rejected),
        (Some(_), _) => Ok(ScanDecision::RecordScan),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_prior_records() {
        assert_eq!(
            same_direction_guard(None, false, Direction::In).unwrap(),
            ScanDecision::RecordScan
        );
    }

    #[test]
    fn opposite_after_lapse_records() {
        assert_eq!(
            same_direction_guard(Some(Direction::In), false, Direction::Out).unwrap(),
            ScanDecision::RecordScan
        );
    }

    #[test]
    fn same_within_window_rejects() {
        assert_eq!(
            same_direction_guard(Some(Direction::In), true, Direction::In).unwrap(),
            ScanDecision::Rejected
        );
    }

    #[test]
    fn same_after_lapse_records() {
        assert_eq!(
            same_direction_guard(Some(Direction::In), false, Direction::In).unwrap(),
            ScanDecision::RecordScan
        );
    }
}
