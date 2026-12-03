//! KPI use-cases: role-scoped registry access + aggregation + escalation.
//!
//! The KPI engine (gate-domain::kpi) is pure; this composes it with RBAC
//! visibility + a KPI store. Mirrors the app's role boundaries:
//! principal=institution-wide, faculty=own scope, sysadmin=infra, warden=gate.

use gate_domain::kpi::{can_view_kpi, latency_sample, registry, Escalation, KpiDef, KpiSample};
use gate_rbac::decision::Decision;

use crate::AppResult;

/// A KPI view scoped to a role's visible KPIs.
pub struct KpiView {
    pub defs: Vec<KpiDef>,
}

/// Which KPIs can this role see? Fail-closed: a role sees only KPIs whose
/// `visible_to_roles` lists it.
pub fn visible_kpis(role: &str) -> Vec<KpiDef> {
    registry()
        .into_iter()
        .filter(|d| can_view_kpi(d, role))
        .collect()
}

/// Aggregate a latency KPI sample from raw observations + check escalation.
pub fn evaluate_latency(
    kpi_id: &str,
    observations_ms: &[f64],
    now: i64,
    escalations: &[Escalation],
) -> AppResult<(KpiSample, Vec<&'static str>)> {
    let sample = latency_sample(kpi_id, observations_ms, now);
    let mut trips = Vec::new();
    for e in escalations {
        let value = sample.p95_ms.unwrap_or(sample.value);
        if e.trips(value) {
            trips.push(e.severity);
        }
    }
    Ok((sample, trips))
}

/// RBAC gate for reading a KPI by role. Returns the decision; the caller maps
/// to 403 on deny.
pub fn kpi_access(role: &str, kpi_id: &str) -> Decision {
    let reg = registry();
    match reg.iter().find(|d| d.id == kpi_id) {
        Some(d) => {
            if can_view_kpi(d, role) {
                Decision::Allow
            } else {
                Decision::DenyPermission
            }
        }
        // Unknown KPI fails closed.
        None => Decision::DenyPermission,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn principal_sees_institutional_not_infra_latency() {
        let vis = visible_kpis("principal");
        let ids: Vec<&str> = vis.iter().map(|d| d.id.as_str()).collect();
        assert!(ids.contains(&"fleet.occupancy_rate"));
        assert!(ids.contains(&"inst.attention_open"));
        assert!(!ids.contains(&"fleet.http_p95")); // sysadmin/admin only
    }

    #[test]
    fn faculty_sees_nothing_fail_closed() {
        let vis = visible_kpis("faculty");
        assert!(vis.is_empty());
    }

    #[test]
    fn sysadmin_sees_latency_kpi() {
        assert_eq!(kpi_access("sysadmin", "fleet.http_p95"), Decision::Allow);
        assert_eq!(
            kpi_access("student", "fleet.http_p95"),
            Decision::DenyPermission
        );
    }

    #[test]
    fn unknown_kpi_fails_closed() {
        assert_eq!(
            kpi_access("sysadmin", "nonexistent.kpi"),
            Decision::DenyPermission
        );
    }

    #[test]
    fn latency_escalation_trips() {
        let obs: Vec<f64> = (1..=1000).map(|i| i as f64).collect(); // p95 ~ 950ms
        let escalations = vec![Escalation {
            above: Some(500.0),
            below: None,
            severity: "critical",
        }];
        let (sample, trips) = evaluate_latency("fleet.http_p95", &obs, 1000, &escalations).unwrap();
        assert!(trips.contains(&"critical"));
        assert!(sample.p95_ms.unwrap() > 500.0);
    }

    #[test]
    fn latency_no_escalation_when_under() {
        let obs: Vec<f64> = (1..=100).map(|i| i as f64).collect(); // p95 ~ 95ms
        let escalations = vec![Escalation {
            above: Some(500.0),
            below: None,
            severity: "critical",
        }];
        let (_, trips) = evaluate_latency("fleet.http_p95", &obs, 1000, &escalations).unwrap();
        assert!(trips.is_empty());
    }
}
