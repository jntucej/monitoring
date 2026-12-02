//! KPI math. Pure, testable. Mirrors `repositories/daily-stats` + analytics.
//!
//! These functions are the "measurements" the performance rules (20) will
//! later attach P50/P95/P99, queue depth, and latency baselines to.

use serde::{Deserialize, Serialize};

/// A single daily KPI snapshot for a gate (or campus-wide).
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct DailyKpi {
    pub date: i64, // yyyymmdd
    pub gate_id: u64,
    pub entries: u64,
    pub exits: u64,
    pub net_flow: i64,
    /// Peak simultaneous occupancy at this gate (for occupancy KPIs).
    pub peak_occupancy: u64,
}

/// Compute net flow. Negative net flow is expected (more exits than entries).
pub fn net_flow(entries: u64, exits: u64) -> i64 {
    entries as i64 - exits as i64
}

/// Build a snapshot, applying the net-flow invariant (entries/exits >= 0,
/// net_flow = entries - exits). Fails the invariant if the caller supplies
/// values that would underflow.
pub fn snapshot(
    date: i64,
    gate_id: u64,
    entries: u64,
    exits: u64,
    peak_occupancy: u64,
) -> DailyKpi {
    DailyKpi {
        date,
        gate_id,
        entries,
        exits,
        net_flow: net_flow(entries, exits),
        peak_occupancy,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn net_flow_signed() {
        assert_eq!(net_flow(10, 4), 6);
        assert_eq!(net_flow(3, 9), -6);
        assert_eq!(net_flow(5, 5), 0);
    }

    #[test]
    fn snapshot_applies_net_flow() {
        let s = snapshot(20261202, 1, 100, 40, 55);
        assert_eq!(s.net_flow, 60);
        assert_eq!(s.peak_occupancy, 55);
    }
}
