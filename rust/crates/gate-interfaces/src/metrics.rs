//! Observability: Prometheus text-exposition `/metrics` stub.
//!
//! No external metrics crate yet — a minimal, dependency-free counter/summary
//! registry so Prometheus can scrape the Rust core immediately. When real
//! histograms (request latency P50/P95/P99, queue depth, event latency,
//! LLM tokens/sec per rule 20) land, they slot in here.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use axum::extract::State;

/// A shared, minimal metrics registry. Inserted into Axum state at `app()` build time.
#[derive(Clone, Default)]
pub struct Metrics {
    inner: Arc<Mutex<MutexInner>>,
}

#[derive(Default)]
struct MutexInner {
    counters: BTreeMap<String, u64>,
}

impl Metrics {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn inc(&self, name: &str) {
        self.inner
            .lock()
            .unwrap()
            .counters
            .entry(name.to_string())
            .or_insert(0);
        *self.inner.lock().unwrap().counters.get_mut(name).unwrap() += 1;
    }

    /// Render Prometheus text exposition format.
    pub fn expose(&self) -> String {
        let mut out = String::from("# gate-rust-core metrics (stub)\n");
        for (name, value) in self.inner.lock().unwrap().counters.iter() {
            out.push_str(&format!("gate_{name} {value}\n"));
        }
        out
    }
}

/// GET /metrics → Prometheus text format.
pub async fn metrics(State(m): State<Metrics>) -> axum::response::Response {
    use axum::http::header::CONTENT_TYPE;
    axum::http::Response::builder()
        .header(CONTENT_TYPE, "text/plain; version=0.0.4")
        .body(m.expose().into())
        .unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inc_and_expose_roundtrip() {
        let m = Metrics::new();
        m.inc("requests_total");
        m.inc("requests_total");
        m.inc("health_ok");
        let text = m.expose();
        assert!(text.contains("gate_requests_total 2"));
        assert!(text.contains("gate_health_ok 1"));
    }
}
