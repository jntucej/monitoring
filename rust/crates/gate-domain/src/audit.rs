//! Audit & reporting domain: append-only audit ledger + API-metrics
//! aggregation + report rollups.
//!
//! Faithful to `audit_logs` + `api_metrics` (schema.sql) + `addAudit`
//! normalization (details always object, request_id folded in).
//!
//! Invariants:
//! - append-only: entries are never mutated or deleted
//! - details normalized to a JSON object (string -> {message}, scalar -> {value})
//! - request_id folded into details when present
//! - aggregation is deterministic + bounded (missing/stale handled)

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// An audit log entry (audit_logs row).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct AuditLog {
    pub action: String,
    pub user_id: Option<String>,
    pub user_name: Option<String>,
    pub user_role: Option<String>,
    pub details: Value,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub timestamp: i64,
    /// Monotonic append seq (integrity check).
    pub seq: u64,
}

/// Normalize details to a JSON object (addAudit semantics).
pub fn normalize_details(details: Value, request_id: Option<&str>) -> Value {
    let obj = match details {
        Value::String(m) => {
            let mut o = serde_json::Map::new();
            o.insert("message".into(), Value::String(m));
            Value::Object(o)
        }
        Value::Object(o) => Value::Object(o),
        other => {
            let mut o = serde_json::Map::new();
            o.insert("value".into(), other);
            Value::Object(o)
        }
    };
    match (request_id, obj) {
        (Some(rid), Value::Object(mut o)) => {
            if !o.contains_key("request_id") {
                o.insert("request_id".into(), Value::String(rid.into()));
            }
            Value::Object(o)
        }
        (_, obj) => obj,
    }
}

/// An append-only audit ledger.
#[derive(Debug, Clone, Default)]
pub struct AuditLedger {
    entries: Vec<AuditLog>,
    next_seq: u64,
}

impl AuditLedger {
    pub fn new() -> Self {
        Self::default()
    }

    /// Append an entry. Returns the assigned seq. Append-only: no mutation.
    pub fn append(
        &mut self,
        action: &str,
        user_id: Option<&str>,
        user_role: Option<&str>,
        details: Value,
        request_id: Option<&str>,
        now: i64,
    ) -> u64 {
        self.next_seq += 1;
        self.entries.push(AuditLog {
            action: action.to_string(),
            user_id: user_id.map(|s| s.to_string()),
            user_name: None,
            user_role: user_role.map(|s| s.to_string()),
            details: normalize_details(details, request_id),
            ip_address: None,
            user_agent: None,
            timestamp: now,
            seq: self.next_seq,
        });
        self.next_seq
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// Read-only filter (audit is never mutated by queries).
    pub fn for_action<'a>(&'a self, action: &'a str) -> impl Iterator<Item = &'a AuditLog> + 'a {
        self.entries.iter().filter(move |e| e.action == action)
    }

    /// Seq-integrity check: entries must be contiguous from 1.
    pub fn verify_integrity(&self) -> bool {
        self.entries
            .iter()
            .enumerate()
            .all(|(i, e)| e.seq == (i as u64 + 1))
    }
}

/// An API-metrics sample (api_metrics row).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ApiMetric {
    pub path: String,
    pub method: String,
    pub status_code: u16,
    pub response_time_ms: u32,
    pub error: Option<String>,
}

/// Deterministic latency aggregation (P50/P95/P99 + throughput) over a
/// bounded window. Empty -> all-zero sample; missing data is explicit.
pub struct ApiMetricSummary {
    pub count: u32,
    pub p50_ms: u32,
    pub p95_ms: u32,
    pub p99_ms: u32,
    pub error_rate: f64, // fraction with status >= 500 or error
    pub is_empty: bool,
}

pub fn summarize(metrics: &[ApiMetric]) -> ApiMetricSummary {
    if metrics.is_empty() {
        return ApiMetricSummary {
            count: 0,
            p50_ms: 0,
            p95_ms: 0,
            p99_ms: 0,
            error_rate: 0.0,
            is_empty: true,
        };
    }
    let mut times: Vec<u32> = metrics.iter().map(|m| m.response_time_ms).collect();
    times.sort();
    let n = times.len();
    let rank = |p: u32| -> usize {
        let idx = (p as usize * n / 100).max(1).min(n);
        idx - 1
    };
    let errors = metrics
        .iter()
        .filter(|m| m.status_code >= 500 || m.error.is_some())
        .count();
    ApiMetricSummary {
        count: n as u32,
        p50_ms: times[rank(50)],
        p95_ms: times[rank(95)],
        p99_ms: times[rank(99)],
        error_rate: errors as f64 / n as f64,
        is_empty: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn details_normalized_to_object() {
        assert_eq!(
            normalize_details(Value::String("boom".into()), None),
            serde_json::json!({"message":"boom"})
        );
        assert_eq!(
            normalize_details(Value::Number(5.into()), None),
            serde_json::json!({"value":5})
        );
        assert_eq!(
            normalize_details(serde_json::json!({"a":1}), Some("r1")),
            serde_json::json!({"a":1,"request_id":"r1"})
        );
        // existing request_id not overwritten
        assert_eq!(
            normalize_details(serde_json::json!({"request_id":"x"}), Some("y")),
            serde_json::json!({"request_id":"x"})
        );
    }

    #[test]
    fn ledger_append_only_and_integrity() {
        let mut l = AuditLedger::new();
        l.append(
            "login",
            Some("u1"),
            Some("student"),
            serde_json::json!({}),
            None,
            100,
        );
        l.append(
            "lockdown.create",
            Some("u1"),
            Some("principal"),
            serde_json::json!({"scope":"campus"}),
            Some("r9"),
            101,
        );
        assert_eq!(l.len(), 2);
        assert!(l.verify_integrity());
        assert_eq!(l.for_action("login").count(), 1);
        let e = &l.entries[1];
        assert_eq!(e.seq, 2);
        assert_eq!(
            e.details,
            serde_json::json!({"scope":"campus","request_id":"r9"})
        );
    }

    #[test]
    fn summarize_latency_deterministic() {
        let ms: Vec<u32> = (1..=100).collect();
        let metrics: Vec<ApiMetric> = ms
            .into_iter()
            .map(|t| ApiMetric {
                path: "/api/x".into(),
                method: "GET".into(),
                status_code: 200,
                response_time_ms: t,
                error: None,
            })
            .collect();
        let s = summarize(&metrics);
        assert_eq!(s.count, 100);
        assert_eq!(s.p50_ms, 50);
        assert_eq!(s.p95_ms, 95);
        assert_eq!(s.p99_ms, 99);
        assert_eq!(s.error_rate, 0.0);
    }

    #[test]
    fn summarize_empty_is_explicit() {
        let s = summarize(&[]);
        assert!(s.is_empty);
        assert_eq!(s.count, 0);
    }

    #[test]
    fn error_rate_counts_5xx_and_errors() {
        let metrics = vec![
            ApiMetric {
                path: "a".into(),
                method: "GET".into(),
                status_code: 200,
                response_time_ms: 10,
                error: None,
            },
            ApiMetric {
                path: "b".into(),
                method: "GET".into(),
                status_code: 500,
                response_time_ms: 10,
                error: None,
            },
            ApiMetric {
                path: "c".into(),
                method: "GET".into(),
                status_code: 200,
                response_time_ms: 10,
                error: Some("x".into()),
            },
        ];
        let s = summarize(&metrics);
        assert!((s.error_rate - 2.0 / 3.0).abs() < 1e-9);
    }
}
