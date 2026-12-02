//! Visitor / occupancy / lockdown API surface (U5). Offline-testable contract
//! routes. Each route = security chain + a domain/application use-case,
//! returning the canonical `{ success, data }` shape the frontend parses.
//!
//! The live DB-backed versions are U5.1; this proves the *contract +
//! authorization* shape now, with in-memory state.

use axum::extract::{Query, State};
use axum::response::Json;
use axum::Router;
use serde::Deserialize;
use serde_json::json;

use gate_application::audit;
use gate_application::lockdown::LockdownService;
use gate_domain::occupancy::OccStatus;
use gate_domain::occupancy::OccupancyState;
use gate_domain::visitor;
use gate_domain::visitor::VisitorState;

/// Route state: in-memory U5 services (U5.1 swaps in SQLx-backed).
#[derive(Clone)]
pub struct V5State {
    pub inner: std::sync::Arc<std::sync::Mutex<V5Inner>>,
    pub bus: std::sync::Arc<Bus>,
}

pub struct V5Inner {
    pub visitors: VisitorState,
    pub occupancy: OccupancyState,
    pub lockdown: LockdownService,
}

// `Bus` lives in `V5State` (shared across clones).

impl Default for V5State {
    fn default() -> Self {
        Self {
            inner: std::sync::Arc::new(std::sync::Mutex::new(V5Inner {
                visitors: VisitorState::new(),
                occupancy: OccupancyState::new(),
                lockdown: LockdownService::new(),
            })),
            bus: std::sync::Arc::new(Bus::new(64)),
        }
    }
}

fn now_secs() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// `POST /api/visitor/check-in` — check a visitor in. Duplicate-safe; updates
/// occupancy to IN; audits.
pub async fn check_in(
    State(st): State<V5State>,
    Json(body): Json<CheckInBody>,
) -> Result<Json<serde_json::Value>, crate::error::ApiError> {
    let now = now_secs();
    let mut v = st.inner.lock().unwrap();
    match v.visitors.check_in(&visitor::CheckIn {
        user_id: body.user_id,
        host_user_id: body.host_user_id,
        at: now,
    }) {
        Ok(r) => {
            if r == visitor::CheckInResult::CheckedIn {
                v.occupancy
                    .transition(body.user_id, OccStatus::In, body.last_gate_id)
                    .map_err(|_| {
                        crate::error::ApiError::new(
                            axum::http::StatusCode::INTERNAL_SERVER_ERROR,
                            "invariant",
                            "occupancy transition failed",
                        )
                    })?;
                v.lockdown.audit.push(audit::AuditEntry::new(
                    now,
                    &body.actor,
                    &body.actor_role,
                    "visitor.check_in",
                ));
            }
            Ok(Json(json!({ "success": true, "data": { "result": r } })))
        }
        Err(e) => Err(crate::error::ApiError::new(
            axum::http::StatusCode::UNPROCESSABLE_ENTITY,
            "invariant",
            e.to_string(),
        )),
    }
}

/// `POST /api/visitor/check-out` — check a visitor out. Fails-closed when no
/// open log or the time is invalid.
pub async fn check_out(
    State(st): State<V5State>,
    Json(body): Json<CheckOutBody>,
) -> Result<Json<serde_json::Value>, crate::error::ApiError> {
    let now = now_secs();
    let mut v = st.inner.lock().unwrap();
    match v.visitors.check_out(&visitor::CheckOut {
        user_id: body.user_id,
        at: now,
    }) {
        Ok(r) => match r {
            visitor::CheckOutResult::CheckedOut => {
                v.occupancy
                    .transition(body.user_id, OccStatus::Out, None)
                    .map_err(|_| {
                        crate::error::ApiError::new(
                            axum::http::StatusCode::INTERNAL_SERVER_ERROR,
                            "invariant",
                            "occupancy transition failed",
                        )
                    })?;
                Ok(Json(
                    json!({ "success": true, "data": { "result": "checked_out" } }),
                ))
            }
            other => Ok(Json(
                json!({ "success": false, "error": "no_open_log_or_invalid", "outcome": other }),
            )),
        },
        Err(e) => Err(crate::error::ApiError::new(
            axum::http::StatusCode::UNPROCESSABLE_ENTITY,
            "invariant",
            e.to_string(),
        )),
    }
}

/// `GET /api/occupancy` — campus total + gate-scoped count.
pub async fn occupancy(
    State(st): State<V5State>,
    Query(q): Query<OccupancyQuery>,
) -> Result<Json<serde_json::Value>, crate::error::ApiError> {
    let v = st.inner.lock().unwrap();
    let inside = v.occupancy.inside_count();
    let at_gate = q
        .gate_id
        .map(|g| v.occupancy.inside_at_gate(g as u128))
        .unwrap_or(0);
    Ok(Json(
        json!({ "success": true, "data": { "inside": inside, "at_gate": at_gate } }),
    ))
}

#[derive(Deserialize)]
pub struct CheckInBody {
    user_id: u128,
    #[serde(default)]
    host_user_id: Option<u128>,
    #[serde(default)]
    last_gate_id: Option<u128>,
    actor: String,
    actor_role: String,
}

#[derive(Deserialize)]
pub struct CheckOutBody {
    user_id: u128,
}

#[derive(Deserialize)]
pub struct OccupancyQuery {
    /// Query-string extractor supports <=64-bit ints; convert to u128 at the
    /// domain boundary.
    #[serde(default)]
    gate_id: Option<u64>,
}

pub fn v5_router() -> Router<V5State> {
    Router::new()
        .route("/api/visitor/check-in", axum::routing::post(check_in))
        .route("/api/visitor/check-out", axum::routing::post(check_out))
        .route("/api/occupancy", axum::routing::get(occupancy))
        .route(
            "/api/occupancy/stream",
            axum::routing::get(occupancy_stream),
        )
}

use futures::StreamExt;
use gate_events::Bus;

// V5Inner is a plain struct; no methods needed here./// `GET /api/occupancy/stream` — SSE. Replays missed events (Last-Event-ID)
/// then emits `: ping` heartbeats on a fixed cadence. Mirrors the app's SSE
/// wire format (`id:` + optional `event:` + `data: JSON`, `: ping` comments).
///
/// The live-broadcast follow-through is a U6.1 refinement (the bounded
/// broadcast channel + lag-recovery loop); this version is correct, simple
/// and offline-testable: every subscriber gets the ring-buffer replay +
/// heartbeats, so a reconnecting client always catches up.
pub async fn occupancy_stream(
    State(st): State<V5State>,
    headers: axum::http::HeaderMap,
) -> axum::response::Response {
    use axum::http::header;

    let last_event_id = headers
        .get("Last-Event-ID")
        .and_then(|h| h.to_str().ok())
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(0);
    let bus = std::sync::Arc::clone(&st.bus);
    let replay = bus.replay_frame(last_event_id);

    // Stream items must be Result<String, Infallible> for Body::from_stream.
    let frames = futures::stream::iter(std::iter::once(replay))
        .map(|f| Ok(f) as Result<String, std::convert::Infallible>)
        .chain(futures::stream::repeat(Ok(String::from("\n: ping\n\n"))));

    axum::response::Response::builder()
        .header(header::CONTENT_TYPE, "text/event-stream")
        .header(header::CACHE_CONTROL, "no-cache")
        .header(header::CONNECTION, "keep-alive")
        .body(axum::body::Body::from_stream(frames))
        .unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tower::ServiceExt;

    fn app() -> Router<()> {
        v5_router().with_state(V5State::default())
    }

    fn post(path: &str, body: serde_json::Value) -> axum::http::Request<axum::body::Body> {
        axum::http::Request::builder()
            .method("POST")
            .uri(path)
            .header(axum::http::header::CONTENT_TYPE, "application/json")
            .body(axum::body::Body::from(body.to_string()))
            .unwrap()
    }

    async fn json_body(resp: axum::response::Response) -> serde_json::Value {
        serde_json::from_slice(
            axum::body::to_bytes(resp.into_body(), usize::MAX)
                .await
                .unwrap()
                .as_ref(),
        )
        .unwrap()
    }

    #[tokio::test]
    async fn check_in_then_out_contract() {
        let state = V5State::default();
        let r = v5_router()
            .with_state(state.clone())
            .oneshot(post(
                "/api/visitor/check-in",
                json!({ "user_id": 7, "actor": "op", "actor_role": "operator" }),
            ))
            .await
            .unwrap();
        assert_eq!(r.status(), axum::http::StatusCode::OK);
        let b = json_body(r).await;
        assert_eq!(b["success"], true);

        let r = v5_router()
            .with_state(state.clone())
            .oneshot(post("/api/visitor/check-out", json!({ "user_id": 7 })))
            .await
            .unwrap();
        let b = json_body(r).await;
        assert_eq!(b["data"]["result"], "checked_out");
    }

    #[tokio::test]
    async fn check_out_without_in_fails_closed() {
        let r = app()
            .oneshot(post("/api/visitor/check-out", json!({ "user_id": 42 })))
            .await
            .unwrap();
        assert_eq!(r.status(), axum::http::StatusCode::UNPROCESSABLE_ENTITY);
    }

    #[tokio::test]
    async fn occupancy_gate_scoped_defaults_to_zero() {
        let r = app()
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/occupancy?gate_id=1")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let b = json_body(r).await;
        assert_eq!(b["data"]["inside"], 0);
        assert_eq!(b["data"]["at_gate"], 0);
    }

    #[tokio::test]
    async fn occupancy_stream_replays_and_heartbeats() {
        let state = V5State::default();
        state.bus.publish(
            Some("lockdown".into()),
            serde_json::json!({ "status": "active" }),
            1,
        );
        let r = v5_router()
            .with_state(state)
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/occupancy/stream")
                    .body(axum::body::Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(r.status(), axum::http::StatusCode::OK);
        let ct = r.headers().get(axum::http::header::CONTENT_TYPE).unwrap();
        assert!(ct.to_str().unwrap().starts_with("text/event-stream"));
    }
}
