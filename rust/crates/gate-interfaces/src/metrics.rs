//! Observability: real Prometheus text-exposition metrics.
//!
//! A minimal, dependency-free counter registry. A middleware increments
//! `http_requests_total{method,path,status}` for every request, so a scrape
//! reflects real traffic instead of a static stub. Histograms (latency
//! P50/P95/P99, queue depth, event latency, LLM tokens/sec per rule 20) slot in
//! here as they land.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use axum::extract::{Request, State};
use axum::middleware::Next;
use axum::response::Response;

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
        *self
            .inner
            .lock()
            .unwrap()
            .counters
            .entry(name.to_string())
            .or_insert(0) += 1;
    }

    pub fn get(&self, name: &str) -> u64 {
        self.inner
            .lock()
            .unwrap()
            .counters
            .get(name)
            .copied()
            .unwrap_or(0)
    }

    /// Record one HTTP request.
    pub fn record_request(&self, method: &str, path: &str, status: u16) {
        self.inc(&format!(
            "http_requests_total{{method=\"{method}\",path=\"{path}\",status=\"{status}\"}}"
        ));
    }

    /// Render Prometheus text exposition format.
    pub fn expose(&self) -> String {
        let mut out = String::from("# gate-rust-core metrics\n# HELP gate_http_requests_total HTTP requests by method, path, status\n# TYPE gate_http_requests_total counter\n");
        for (name, value) in self.inner.lock().unwrap().counters.iter() {
            out.push_str(&format!("gate_{name} {value}\n"));
        }
        out
    }
}

/// Middleware: count every request that reaches the core.
pub async fn track_requests(State(m): State<Metrics>, req: Request, next: Next) -> Response {
    let method = req.method().as_str().to_string();
    let path = req.uri().path().to_string();
    let res = next.run(req).await;
    m.record_request(&method, &path, res.status().as_u16());
    res
}

/// GET /metrics → Prometheus text format.
pub async fn metrics(State(m): State<Metrics>) -> axum::response::Response {
    use axum::http::header::CONTENT_TYPE;
    axum::response::Response::builder()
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

    #[test]
    fn records_requests_with_labels() {
        let m = Metrics::new();
        m.record_request("GET", "/api/gates", 200);
        m.record_request("GET", "/api/gates", 200);
        m.record_request("GET", "/api/gates", 401);
        let text = m.expose();
        assert!(text.contains(
            "gate_http_requests_total{method=\"GET\",path=\"/api/gates\",status=\"200\"} 2"
        ));
        assert!(text.contains(
            "gate_http_requests_total{method=\"GET\",path=\"/api/gates\",status=\"401\"} 1"
        ));
        assert_eq!(
            m.get("http_requests_total{method=\"GET\",path=\"/api/gates\",status=\"200\"}"),
            2
        );
    }
}
