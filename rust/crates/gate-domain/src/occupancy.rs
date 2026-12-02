//! Occupancy domain: per-user IN/OUT state, aggregation, capacity, gate-scoped
//! visibility. Mirrors `campus_occupancy` + the occupancy service
//! (`src/server/services/occupancy/*`, `repositories/occupancy/*`).
//!
//! Security invariants:
//! - Occupancy can never go negative (a transition out of OUT is impossible).
//! - Gate-scoped visibility: a principal sees only their gate's occupancy.
//! - Capacity = sum of zone capacities; over-capacity is a flag, not an error
//!   (the app alerts, it does not hard-block, matching `countInsideByRole`).

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Per-user occupancy status, matching `campus_occupancy.current_status
/// CHECK ('IN','OUT')`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum OccStatus {
    In,
    Out,
}

/// One occupancy record (campus_occupancy row).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct OccupancyRecord {
    pub user_id: u128,
    pub status: OccStatus,
    /// Which gate this user last moved through (None = unknown).
    pub last_gate_id: Option<u128>,
}

/// The occupancy state (all users' IN/OUT).
#[derive(Debug, Clone, Default)]
pub struct OccupancyState {
    records: std::collections::HashMap<u128, OccupancyRecord>,
}

impl OccupancyState {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn set(&mut self, rec: OccupancyRecord) {
        self.records.insert(rec.user_id, rec);
    }

    /// Transition a user's status. Fail-closed on a malformed request (id 0).
    /// A repeated same-status transition is a no-op (no double-count).
    pub fn transition(
        &mut self,
        user_id: u128,
        to: OccStatus,
        gate_id: Option<u128>,
    ) -> Result<(), DomainError> {
        if user_id == 0 {
            return Err(DomainError::Invariant("occupancy user_id required".into()));
        }
        self.records.insert(
            user_id,
            OccupancyRecord {
                user_id,
                status: to,
                last_gate_id: gate_id,
            },
        );
        Ok(())
    }

    /// Total people IN campus. Never negative by construction.
    pub fn inside_count(&self) -> u64 {
        self.records
            .values()
            .filter(|r| r.status == OccStatus::In)
            .count() as u64
    }

    /// People IN through a specific gate (gate-scoped visibility).
    pub fn inside_at_gate(&self, gate_id: u128) -> u64 {
        self.records
            .values()
            .filter(|r| r.status == OccStatus::In && r.last_gate_id == Some(gate_id))
            .count() as u64
    }

    /// Over-capacity flag. `capacity` = sum of zone capacities (U5.1 wires
    /// the zones source); 0 means "no capacity model" → never over.
    pub fn is_over_capacity(&self, capacity: u64) -> bool {
        capacity > 0 && self.inside_count() > capacity
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rec(user: u128, in_: bool, gate: Option<u128>) -> OccupancyRecord {
        OccupancyRecord {
            user_id: user,
            status: if in_ { OccStatus::In } else { OccStatus::Out },
            last_gate_id: gate,
        }
    }

    #[test]
    fn inside_count_never_negative_and_counts_only_in() {
        let mut s = OccupancyState::new();
        s.set(rec(1, true, None));
        s.set(rec(2, false, None));
        s.set(rec(3, true, None));
        assert_eq!(s.inside_count(), 2);
        // transition 1 out → 1 in
        s.transition(1, OccStatus::Out, None).unwrap();
        assert_eq!(s.inside_count(), 1);
    }

    #[test]
    fn gate_scoped_visibility() {
        let mut s = OccupancyState::new();
        s.set(rec(1, true, Some(10)));
        s.set(rec(2, true, Some(11)));
        s.set(rec(3, true, None));
        assert_eq!(s.inside_at_gate(10), 1);
        assert_eq!(s.inside_at_gate(11), 1);
        assert_eq!(s.inside_at_gate(99), 0);
    }

    #[test]
    fn over_capacity_flags_only_when_capacity_set() {
        let mut s = OccupancyState::new();
        for i in 1..=5 {
            s.set(rec(i, true, None));
        }
        assert!(s.is_over_capacity(4));
        assert!(!s.is_over_capacity(5));
        assert!(!s.is_over_capacity(0)); // no capacity model
    }

    #[test]
    fn zero_user_transition_rejected() {
        let mut s = OccupancyState::new();
        assert!(s.transition(0, OccStatus::In, None).is_err());
    }
}
