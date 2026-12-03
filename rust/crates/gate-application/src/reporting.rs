//! Audit + reporting use-cases: append-to-ledger + aggregate a report.
//!
//! Composes gate-domain::{audit, kpi}. The report is deterministic + bounded;
//! a role may only see the KPIs it is visible to (role boundary preserved).

use gate_domain::audit::{summarize, ApiMetric, AuditLedger};
use gate_domain::kpi::{can_view_kpi, registry};

use crate::AppResult;

/// Append an audit entry to the ledger.
pub fn record_audit(
    ledger: &mut AuditLedger,
    action: &str,
    user_id: Option<&str>,
    user_role: Option<&str>,
    details: serde_json::Value,
    request_id: Option<&str>,
    now: i64,
) -> u64 {
    ledger.append(action, user_id, user_role, details, request_id, now)
}

/// A report: API-metrics summary + the KPIs a role may view.
pub struct Report {
    pub api: gate_domain::audit::ApiMetricSummary,
    pub visible_kpis: Vec<String>,
}

/// Build a role-scoped report. Fail-closed on an unknown role (sees nothing).
pub fn build_report(role: &str, metrics: &[ApiMetric]) -> AppResult<Report> {
    let visible_kpis = registry()
        .into_iter()
        .filter(|d| can_view_kpi(d, role))
        .map(|d| d.id)
        .collect();
    Ok(Report {
        api: summarize(metrics),
        visible_kpis,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use gate_domain::audit::ApiMetric;

    fn metric(status: u16) -> ApiMetric {
        ApiMetric {
            path: "/api/gates".into(),
            method: "GET".into(),
            status_code: status,
            response_time_ms: 20,
            error: None,
        }
    }

    #[test]
    fn sysadmin_report_sees_infra_kpis() {
        let rep = build_report("sysadmin", &[metric(200), metric(500)]).unwrap();
        assert!(rep.visible_kpis.iter().any(|k| k.contains("http_p95")));
        assert!((rep.api.error_rate - 0.5).abs() < 1e-9);
    }

    #[test]
    fn student_report_fails_closed() {
        let rep = build_report("student", &[metric(200)]).unwrap();
        assert!(rep.visible_kpis.is_empty()); // no KPI visible to student
    }

    #[test]
    fn audit_append_returns_seq() {
        let mut l = AuditLedger::new();
        let s1 = record_audit(
            &mut l,
            "login",
            Some("u1"),
            Some("student"),
            serde_json::json!({}),
            Some("r1"),
            100,
        );
        let s2 = record_audit(
            &mut l,
            "logout",
            Some("u1"),
            Some("student"),
            serde_json::json!({}),
            None,
            101,
        );
        assert_eq!(s1, 1);
        assert_eq!(s2, 2);
        assert!(l.verify_integrity());
    }
}
