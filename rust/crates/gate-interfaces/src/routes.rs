//! Domain HTTP routes. Each route = the security chain + a domain use-case.
//!
//! In U4 only `GET /api/gates` is live — the smallest verifiable domain route.
//! It enforces the role gate (mirror of the TS `requiredRole`) through the
//! RBAC engine so it stays server-authoritative (rule 12), then returns the
//! canonical `{ success, data }` shape the frontend already parses.

use axum::http::{HeaderMap, StatusCode};
use axum::response::Json;
use axum::routing::get;
use axum::Router;
use serde_json::json;

use crate::chain::ChainConfig;
use gate_domain::gate::Gate;
use gate_infrastructure::gates::{GateList, GateSource, MemoryGateSource};
use gate_rbac::decision::Decision;

/// Route-level state: the gate source (Postgres-backed when configured;
/// in-memory otherwise so the core boots offline) + the optional auth chain.
#[derive(Clone)]
pub struct RouteState {
    pub gate_source: std::sync::Arc<dyn GateSource>,
    /// Present in production (JWT key ring configured). When `None` the core is
    /// running offline and the route is ungated (tests/dev only).
    pub auth: Option<ChainConfig>,
}

impl RouteState {
    /// Empty in-memory source (offline/tests), no auth.
    pub fn memory() -> Self {
        Self {
            gate_source: std::sync::Arc::new(MemoryGateSource::new(vec![])),
            auth: None,
        }
    }

    /// Use any injectable gate source (no auth).
    pub fn with_source(source: std::sync::Arc<dyn GateSource>) -> Self {
        Self {
            gate_source: source,
            auth: None,
        }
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

/// `GET /api/gates` — list active gates.
///
/// When the auth chain is configured, the request must carry a valid access
/// token and the verified role must be allowed to list gates (server-side
/// authority, rule 12). Offline (no chain) the route is ungated for tests.
pub async fn list_gates(
    state: axum::extract::State<RouteState>,
    headers: HeaderMap,
) -> Result<Json<serde_json::Value>, crate::error::ApiError> {
    if let Some(cfg) = &state.auth {
        let token = bearer_token(&headers).ok_or_else(|| {
            crate::error::ApiError::unauthorized("missing bearer token")
        })?;
        let device = headers
            .get("x-device-id")
            .and_then(|v| v.to_str().ok());
        let auth = cfg.verify_with_device(token, device).map_err(|s| {
            if s == StatusCode::UNAUTHORIZED {
                crate::error::ApiError::unauthorized("invalid token")
            } else {
                crate::error::ApiError::forbidden("device binding failed")
            }
        })?;
        if can_list_gates(&auth.role) != Decision::Allow {
            return Err(crate::error::ApiError::forbidden("role may not list gates"));
        }
    }

    let list: GateList = state.gate_source.list().await.map_err(|_| {
        crate::error::ApiError::new(
            axum::http::StatusCode::INTERNAL_SERVER_ERROR,
            "internal",
            "failed to list gates",
        )
    })?;
    let gates: Vec<Gate> = list.gates;
    Ok(Json(json!({ "success": true, "data": gates })))
}

/// Build the domain router.
pub fn domain_router() -> Router<RouteState> {
    Router::new().route("/api/gates", get(list_gates))
}

/// Role allow-list mirroring the TS `requiredRole` for `/api/gates`.
pub const GATES_LIST_ROLES: &[&str] = &["admin", "sysadmin", "operator", "supervisor", "principal"];

/// Decide whether a role may list gates (server-authoritative).
pub fn can_list_gates(role: &str) -> Decision {
    if GATES_LIST_ROLES.contains(&role) {
        Decision::Allow
    } else {
        Decision::DenyPermission
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use gate_rbac::decision::Decision;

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
}
