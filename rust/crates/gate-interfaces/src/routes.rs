//! Domain HTTP routes. Each route = the security chain + a domain use-case.
//!
//! Live:
//! - `GET /api/gates`          — active gate list (Postgres or in-memory)
//! - `GET /api/admin/presence` — real presence split + roster + at-risk
//! - `GET /api/gate/stream`    — real SSE feed (ring replay + live broadcast)
//!
//! Every route enforces the role gate server-side (mirror of the TS
//! `requiredRole`) through the RBAC engine (rule 12). Offline (no key ring)
//! routes are ungated for tests/dev only.

use std::collections::HashSet;
use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::Json;
use axum::routing::get;
use axum::Router;
use futures::StreamExt;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::chain::{ChainConfig, RequestAuth};
use gate_domain::gate::Gate;
use gate_events::{BufferedEvent, Bus};
use gate_infrastructure::activity::{GateActivitySource, MemoryGateActivitySource};
use gate_infrastructure::gates::{GateList, GateSource, MemoryGateSource};
use gate_infrastructure::presence::{MemoryPresenceSource, PresenceSource};
use gate_rbac::decision::Decision;

/// Route-level state: injectable data sources + the optional auth chain + the
/// shared real-time event bus.
#[derive(Clone)]
pub struct RouteState {
    pub gate_source: Arc<dyn GateSource>,
    pub presence_source: Arc<dyn PresenceSource>,
    pub activity_source: Arc<dyn GateActivitySource>,
    pub bus: Arc<Bus>,
    /// Present in production (JWT key ring configured). When `None` the core is
    /// running offline and the routes are ungated (tests/dev only).
    pub auth: Option<ChainConfig>,
}

impl RouteState {
    /// Empty in-memory sources (offline/tests), no auth.
    pub fn memory() -> Self {
        Self {
            gate_source: Arc::new(MemoryGateSource::new(vec![])),
            presence_source: Arc::new(MemoryPresenceSource::empty()),
            activity_source: Arc::new(MemoryGateActivitySource::empty()),
            bus: Arc::new(Bus::new(256)),
            auth: None,
        }
    }

    /// Use any injectable gate source (no auth).
    pub fn with_source(source: Arc<dyn GateSource>) -> Self {
        Self {
            gate_source: source,
            ..Self::memory()
        }
    }

    pub fn with_presence(mut self, source: Arc<dyn PresenceSource>) -> Self {
        self.presence_source = source;
        self
    }

    pub fn with_activity(mut self, source: Arc<dyn GateActivitySource>) -> Self {
        self.activity_source = source;
        self
    }

    pub fn with_bus(mut self, bus: Arc<Bus>) -> Self {
        self.bus = bus;
        self
    }

    /// Attach the auth chain (server-authoritative role gate).
    pub fn with_auth(mut self, auth: Option<ChainConfig>) -> Self {
        self.auth = auth;
        self
    }
}

/// Extract a `Bearer <token>` value from the Authorization header.
fn bearer_token(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .map(|t| t.trim())
        .filter(|t| !t.is_empty())
}

/// Verify the request when the auth chain is configured. `Ok(None)` means the
/// core is running offline (no key ring) and the route is ungated.
fn authenticate(
    state: &RouteState,
    headers: &HeaderMap,
    query_token: Option<&str>,
) -> Result<Option<RequestAuth>, crate::error::ApiError> {
    let Some(cfg) = &state.auth else {
        return Ok(None);
    };
    let token = bearer_token(headers)
        .or(query_token)
        .ok_or_else(|| crate::error::ApiError::unauthorized("missing bearer token"))?;
    let device = headers.get("x-device-id").and_then(|v| v.to_str().ok());
    let auth = cfg.verify_with_device(token, device).map_err(|s| {
        if s == StatusCode::UNAUTHORIZED {
            crate::error::ApiError::unauthorized("invalid token")
        } else {
            crate::error::ApiError::forbidden("device binding failed")
        }
    })?;
    Ok(Some(auth))
}

fn require_role(
    auth: &Option<RequestAuth>,
    allowed: &[&str],
    message: &'static str,
) -> Result<(), crate::error::ApiError> {
    if let Some(a) = auth {
        if !allowed.contains(&a.role.as_str()) {
            return Err(crate::error::ApiError::forbidden(message));
        }
    }
    Ok(())
}

/// `GET /api/gates` — list active gates.
pub async fn list_gates(
    State(state): State<RouteState>,
    headers: HeaderMap,
) -> Result<Json<Value>, crate::error::ApiError> {
    let auth = authenticate(&state, &headers, None)?;
    require_role(&auth, GATES_LIST_ROLES, "role may not list gates")?;

    let list: GateList = state.gate_source.list().await.map_err(|_| {
        crate::error::ApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal",
            "failed to list gates",
        )
    })?;
    let gates: Vec<Gate> = list.gates;
    Ok(Json(json!({ "success": true, "data": gates })))
}

/// `GET /api/admin/presence` — real presence split, roster, and at-risk flags.
pub async fn admin_presence(
    State(state): State<RouteState>,
    headers: HeaderMap,
) -> Result<Json<Value>, crate::error::ApiError> {
    let auth = authenticate(&state, &headers, None)?;
    require_role(&auth, PRESENCE_ROLES, "role may not view presence")?;

    let snapshot = state.presence_source.snapshot().await.map_err(|e| {
        tracing::error!(error = %e, "presence snapshot failed");
        crate::error::ApiError::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "internal",
            "failed to load presence",
        )
    })?;
    Ok(Json(json!({ "success": true, "data": snapshot })))
}

#[derive(Debug, Deserialize)]
pub struct StreamQuery {
    /// Fallback bearer token for browser `EventSource`, which cannot set an
    /// Authorization header. Only used in dev/integration (the core is never
    /// mounted in production without the Next BFF proxy forwarding the header).
    pub access_token: Option<String>,
    pub last_event_id: Option<String>,
}

/// `GET /api/gate/stream` — SSE feed of real gate activity.
///
/// The background poller publishes a `gate_status` event whenever the campus
/// snapshot changes; each subscriber replays missed events from the ring
/// buffer (`Last-Event-ID`) and then receives live events, filtered to the
/// caller's visible gate scope (operator → own gate, supervisor → supervised
/// set, campus-wide roles → all).
pub async fn gate_stream(
    State(state): State<RouteState>,
    headers: HeaderMap,
    Query(q): Query<StreamQuery>,
) -> Result<
    Sse<impl futures::Stream<Item = Result<Event, Infallible>> + Send + 'static>,
    crate::error::ApiError,
> {
    let auth = authenticate(&state, &headers, q.access_token.as_deref())?;
    require_role(
        &auth,
        GATE_STREAM_ROLES,
        "role may not stream gate activity",
    )?;

    // Resolve the gate scope once (fail-closed on an empty scope).
    let allowed: Option<HashSet<String>> = match auth.as_ref() {
        None => None,
        Some(a) => {
            let scope = state
                .activity_source
                .gate_scope_for_user(&a.user_id, &a.role)
                .await
                .map_err(|e| {
                    tracing::error!(error = %e, "gate scope resolution failed");
                    crate::error::ApiError::new(
                        StatusCode::INTERNAL_SERVER_ERROR,
                        "internal",
                        "failed to resolve gate scope",
                    )
                })?;
            scope.map(|ids| ids.into_iter().collect())
        }
    };

    let now = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true);
    let mut initial: Vec<Event> = Vec::new();
    initial.push(
        Event::default().event("connected").data(
            json!({ "event": "connected", "timestamp": now, "message": "Gate EventStream active" })
                .to_string(),
        ),
    );

    let last_id = q
        .last_event_id
        .as_deref()
        .or_else(|| headers.get("last-event-id").and_then(|v| v.to_str().ok()))
        .and_then(|v| v.trim().parse::<u64>().ok())
        .unwrap_or(0);

    if last_id > 0 {
        for ev in state.bus.ring().replay_since(last_id) {
            if let Some(e) = filter_event(&ev, &allowed) {
                initial.push(e);
            }
        }
    } else {
        let highest = state.bus.ring().highest();
        if highest > 0 {
            initial.push(
                Event::default()
                    .id(highest.to_string())
                    .event("resubscribe")
                    .data(
                        json!({ "event": "resubscribe", "highestId": highest, "timestamp": now })
                            .to_string(),
                    ),
            );
        }
    }

    let rx = state.bus.subscribe();
    let live = futures::stream::unfold((rx, allowed), |(mut rx, allowed)| async move {
        loop {
            match rx.recv().await {
                Ok(ev) => {
                    if let Some(e) = filter_event(&ev, &allowed) {
                        return Some((Ok::<Event, Infallible>(e), (rx, allowed)));
                    }
                }
                Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                Err(_) => return None,
            }
        }
    });

    let stream =
        futures::stream::iter(initial.into_iter().map(Ok::<Event, Infallible>)).chain(live);
    Ok(Sse::new(stream).keep_alive(
        KeepAlive::new()
            .interval(Duration::from_secs(15))
            .text("ping"),
    ))
}

/// Render a buffered event, applying the caller's gate scope to `gate_status`
/// payloads. Events with no visible gates are dropped (not leaked).
fn filter_event(ev: &BufferedEvent, allowed: &Option<HashSet<String>>) -> Option<Event> {
    let Some(set) = allowed else {
        return Some(render(ev.id, ev.event.as_deref(), ev.data.clone()));
    };
    if ev.data.get("type").and_then(|v| v.as_str()) != Some("gate_status") {
        return Some(render(ev.id, ev.event.as_deref(), ev.data.clone()));
    }

    let mut data = ev.data.clone();
    if let Some(gates) = data.get_mut("gates").and_then(|v| v.as_array_mut()) {
        gates.retain(|g| {
            g.get("gateId")
                .and_then(|v| v.as_str())
                .map(|id| set.contains(id))
                .unwrap_or(false)
        });
        if gates.is_empty() {
            return None;
        }
    }
    Some(render(ev.id, ev.event.as_deref(), data))
}

fn render(id: u64, event: Option<&str>, data: Value) -> Event {
    let mut e = Event::default().id(id.to_string()).data(data.to_string());
    if let Some(name) = event {
        e = e.event(name);
    }
    e
}

/// Build the domain router.
pub fn domain_router() -> Router<RouteState> {
    Router::new()
        .route("/api/gates", get(list_gates))
        .route("/api/admin/presence", get(admin_presence))
        .route("/api/gate/stream", get(gate_stream))
}

/// Role allow-list mirroring the TS `requiredRole` for `/api/gates`.
pub const GATES_LIST_ROLES: &[&str] = &["admin", "sysadmin", "operator", "supervisor", "principal"];

/// Role allow-list mirroring `/api/admin/presence`.
pub const PRESENCE_ROLES: &[&str] = &[
    "sysadmin",
    "admin",
    "principal",
    "vice_principal",
    "hod",
    "supervisor",
    "hostel_manager",
];

/// Role allow-list mirroring `/api/gate/stream`.
pub const GATE_STREAM_ROLES: &[&str] = &["sysadmin", "admin", "operator", "supervisor", "oie"];

/// Decide whether a role may list gates (server-authoritative).
pub fn can_list_gates(role: &str) -> Decision {
    if GATES_LIST_ROLES.contains(&role) {
        Decision::Allow
    } else {
        Decision::DenyPermission
    }
}

/// Decide whether a role may view presence (server-authoritative).
pub fn can_view_presence(role: &str) -> Decision {
    if PRESENCE_ROLES.contains(&role) {
        Decision::Allow
    } else {
        Decision::DenyPermission
    }
}

/// Decide whether a role may open the gate SSE stream.
pub fn can_stream_gates(role: &str) -> Decision {
    if GATE_STREAM_ROLES.contains(&role) {
        Decision::Allow
    } else {
        Decision::DenyPermission
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn role_gate_allows_listed_roles() {
        assert_eq!(can_list_gates("admin"), Decision::Allow);
        assert_eq!(can_list_gates("operator"), Decision::Allow);
        assert_eq!(can_list_gates("principal"), Decision::Allow);
    }

    #[test]
    fn role_gate_denies_unlisted() {
        assert_eq!(can_list_gates("student"), Decision::DenyPermission);
        assert_eq!(can_list_gates("hacker"), Decision::DenyPermission);
    }

    #[test]
    fn presence_gate_matches_ts_allowlist() {
        for r in [
            "admin",
            "principal",
            "vice_principal",
            "hod",
            "supervisor",
            "hostel_manager",
            "sysadmin",
        ] {
            assert_eq!(
                can_view_presence(r),
                Decision::Allow,
                "{r} should be allowed"
            );
        }
        assert_eq!(can_view_presence("student"), Decision::DenyPermission);
        assert_eq!(can_view_presence("operator"), Decision::DenyPermission);
    }

    #[test]
    fn stream_gate_matches_ts_allowlist() {
        for r in ["admin", "sysadmin", "operator", "supervisor", "oie"] {
            assert_eq!(
                can_stream_gates(r),
                Decision::Allow,
                "{r} should be allowed"
            );
        }
        assert_eq!(can_stream_gates("student"), Decision::DenyPermission);
    }

    #[test]
    fn scope_filter_drops_cross_gate_events() {
        let ev = BufferedEvent {
            id: 5,
            event: Some("gate_status".into()),
            data: json!({
                "type": "gate_status",
                "gates": [
                    { "gateId": "g1", "status": "active", "recentScans": 3 },
                    { "gateId": "g2", "status": "idle", "recentScans": 0 }
                ],
                "totalActive": 1
            }),
            at: 1,
        };
        let allowed: Option<HashSet<String>> = Some(["g1".to_string()].into_iter().collect());
        // g1 is visible → the event is retained.
        assert!(filter_event(&ev, &allowed).is_some());
    }

    #[test]
    fn scope_filter_hides_event_with_no_visible_gates() {
        let ev = BufferedEvent {
            id: 6,
            event: Some("gate_status".into()),
            data: json!({
                "type": "gate_status",
                "gates": [{ "gateId": "g2", "status": "idle", "recentScans": 0 }]
            }),
            at: 1,
        };
        let allowed: Option<HashSet<String>> = Some(["g1".to_string()].into_iter().collect());
        assert!(filter_event(&ev, &allowed).is_none());
    }
}
