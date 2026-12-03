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

// ============================================================================
// KPI engine: typed registry, percentiles, escalation, role-scoped visibility.
//
// Extends the daily-stats snapshot above. Mirrors the app's KPI surfaces:
// - application KPIs (fleet.*/host.* Prometheus NamedQueries) and
//   institutional KPIs (attention severity, daily_stats)
// - role visibility: principal=institution-wide, faculty=own scope,
//   sysadmin=infrastructure, warden=gate-supervision (merged)
// ============================================================================

/// A KPI value class.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum KpiKind {
    /// A ratio/percent (e.g. attendance_pct, occupancy ratio).
    Rate,
    /// A count (e.g. active lockdowns, open alerts).
    Count,
    /// A latency/throughput measurement with percentiles.
    Latency,
}

/// A KPI definition in the registry.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct KpiDef {
    pub id: String,
    pub kind: KpiKind,
    /// Which domain the KPI belongs to (app vs infra vs institutional).
    pub domain: String,
    /// Roles that may view this KPI (empty = restricted; checked against RBAC).
    pub visible_to_roles: Vec<String>,
    /// Unit label.
    pub unit: String,
}

/// A measured KPI sample.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct KpiSample {
    pub kpi_id: String,
    pub value: f64,
    /// Latency percentiles (only for KpiKind::Latency); empty otherwise.
    pub p50_ms: Option<f64>,
    pub p95_ms: Option<f64>,
    pub p99_ms: Option<f64>,
    /// When the sample was taken (unix secs).
    pub at: i64,
}

impl KpiSample {
    /// Is this sample stale relative to `now` + a max freshness window?
    pub fn is_stale(&self, now: i64, max_age_secs: i64) -> bool {
        now - self.at > max_age_secs
    }

    /// Is the sample's value in a valid range? Counts/rates must be >= 0.
    pub fn is_valid(&self, kind: KpiKind) -> bool {
        match kind {
            KpiKind::Rate => (0.0..=100.0).contains(&self.value),
            KpiKind::Count => self.value >= 0.0,
            KpiKind::Latency => {
                // percentiles must be ordered: p50 <= p95 <= p99 (when present)
                let mut prev: Option<f64> = None;
                for p in [self.p50_ms, self.p95_ms, self.p99_ms] {
                    if let (Some(pv), Some(prev_v)) = (p, prev) {
                        if pv < prev_v {
                            return false;
                        }
                    }
                    prev = p;
                }
                true
            }
        }
    }
}

/// Compute P50/P95/P99 from a sample of latency observations (ms).
/// Nearest-rank method; returns None for an empty sample.
pub fn percentiles(samples_ms: &[f64]) -> (Option<f64>, Option<f64>, Option<f64>) {
    if samples_ms.is_empty() {
        return (None, None, None);
    }
    let mut sorted: Vec<f64> = samples_ms.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let n = sorted.len();
    let rank = |p: f64| -> usize {
        // nearest-rank: ceil(p/100 * n), 1-indexed -> 0-indexed
        let idx = (((p / 100.0) * n as f64).ceil() as usize).max(1).min(n);
        idx - 1
    };
    (
        Some(sorted[rank(50.0)]),
        Some(sorted[rank(95.0)]),
        Some(sorted[rank(99.0)]),
    )
}

/// An escalation threshold. When a sample breaches it, the KPI escalates.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Escalation {
    pub above: Option<f64>,
    pub below: Option<f64>,
    pub severity: &'static str,
}

impl Escalation {
    /// Does this value trip the escalation?
    pub fn trips(&self, value: f64) -> bool {
        if let Some(a) = self.above {
            if value > a {
                return true;
            }
        }
        if let Some(b) = self.below {
            if value < b {
                return true;
            }
        }
        false
    }
}

/// Role-scoped visibility for a KPI. Fail-closed: empty visible_to_roles means
/// the KPI is visible to NO one unless the role is explicitly listed.
pub fn can_view_kpi(def: &KpiDef, role: &str) -> bool {
    def.visible_to_roles.iter().any(|r| r == role)
}

/// Build a latency KPI sample from raw observations.
pub fn latency_sample(kpi_id: &str, observations_ms: &[f64], at: i64) -> KpiSample {
    let (p50, p95, p99) = percentiles(observations_ms);
    let value = p50.unwrap_or(0.0);
    KpiSample {
        kpi_id: kpi_id.to_string(),
        value,
        p50_ms: p50,
        p95_ms: p95,
        p99_ms: p99,
        at,
    }
}

/// Canonical KPI registry (application + institutional KPIs).
pub fn registry() -> Vec<KpiDef> {
    vec![
        KpiDef {
            id: "fleet.http_p95".into(),
            kind: KpiKind::Latency,
            domain: "app".into(),
            visible_to_roles: vec!["sysadmin".into(), "admin".into()],
            unit: "ms".into(),
        },
        KpiDef {
            id: "fleet.occupancy_rate".into(),
            kind: KpiKind::Rate,
            domain: "infra".into(),
            visible_to_roles: vec![
                "principal".into(),
                "admin".into(),
                "sysadmin".into(),
                "warden".into(),
            ],
            unit: "%".into(),
        },
        KpiDef {
            id: "inst.attention_open".into(),
            kind: KpiKind::Count,
            domain: "institutional".into(),
            visible_to_roles: vec![
                "principal".into(),
                "vice_principal".into(),
                "admin".into(),
                "sysadmin".into(),
                "warden".into(),
            ],
            unit: "items".into(),
        },
    ]
}

#[cfg(test)]
mod kpi_engine_tests {
    use super::*;

    #[test]
    fn percentiles_ordered_and_bounded() {
        let data: Vec<f64> = (1..=100).map(|i| i as f64).collect();
        let (p50, p95, p99) = percentiles(&data);
        assert_eq!(p50, Some(50.0));
        assert_eq!(p95, Some(95.0));
        assert_eq!(p99, Some(99.0));
    }

    #[test]
    fn percentiles_empty_is_none() {
        assert_eq!(percentiles(&[]), (None, None, None));
    }

    #[test]
    fn single_sample_percentiles() {
        let (p50, p95, p99) = percentiles(&[42.0]);
        assert_eq!(p50, Some(42.0));
        assert_eq!(p95, Some(42.0));
        assert_eq!(p99, Some(42.0));
    }

    #[test]
    fn rate_validity_bounds() {
        let reg = registry();
        let def = reg.iter().find(|d| d.id == "fleet.occupancy_rate").unwrap();
        let ok = KpiSample {
            kpi_id: def.id.clone(),
            value: 75.0,
            p50_ms: None,
            p95_ms: None,
            p99_ms: None,
            at: 0,
        };
        assert!(ok.is_valid(KpiKind::Rate));
        let bad = KpiSample {
            kpi_id: def.id.clone(),
            value: 150.0,
            p50_ms: None,
            p95_ms: None,
            p99_ms: None,
            at: 0,
        };
        assert!(!bad.is_valid(KpiKind::Rate)); // > 100% is invalid
    }

    #[test]
    fn staleness_detection() {
        let s = KpiSample {
            kpi_id: "x".into(),
            value: 1.0,
            p50_ms: None,
            p95_ms: None,
            p99_ms: None,
            at: 1000,
        };
        assert!(!s.is_stale(1060, 60)); // 60s old, window 60 -> not stale
        assert!(s.is_stale(1061, 60)); // 61s old -> stale
    }

    #[test]
    fn escalation_trips() {
        let above = Escalation {
            above: Some(90.0),
            below: None,
            severity: "critical",
        };
        assert!(above.trips(95.0));
        assert!(!above.trips(85.0));
        let below = Escalation {
            above: None,
            below: Some(10.0),
            severity: "warning",
        };
        assert!(below.trips(5.0));
        assert!(!below.trips(15.0));
    }

    #[test]
    fn role_visibility_fail_closed() {
        let def = KpiDef {
            id: "x".into(),
            kind: KpiKind::Rate,
            domain: "d".into(),
            visible_to_roles: vec!["sysadmin".into()],
            unit: "".into(),
        };
        assert!(can_view_kpi(&def, "sysadmin"));
        assert!(!can_view_kpi(&def, "student"));
        assert!(!can_view_kpi(&def, "operator"));
    }

    #[test]
    fn registry_principal_wide_visible() {
        let reg = registry();
        let occ = reg.iter().find(|d| d.id == "fleet.occupancy_rate").unwrap();
        assert!(can_view_kpi(occ, "principal"));
        // faculty has no occupancy KPI visibility
        assert!(!can_view_kpi(occ, "faculty"));
    }

    #[test]
    fn latency_sample_orders_percentiles() {
        let obs: Vec<f64> = (1..=100).map(|i| i as f64).collect();
        let s = latency_sample("fleet.http_p95", &obs, 100);
        assert!(s.p50_ms <= s.p95_ms && s.p95_ms <= s.p99_ms);
        assert!(s.is_valid(KpiKind::Latency));
    }

    #[test]
    fn invalid_percentile_order_rejected() {
        let s = KpiSample {
            kpi_id: "x".into(),
            value: 1.0,
            p50_ms: Some(100.0),
            p95_ms: Some(50.0), // out of order
            p99_ms: Some(90.0),
            at: 0,
        };
        assert!(!s.is_valid(KpiKind::Latency));
    }
}
