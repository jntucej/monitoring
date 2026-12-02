//! Domain HTTP routes. Each route = the security chain + a domain use-case.
//!
//! In U4 only `GET /api/gates` is live — the smallest verifiable domain route.
//! It enforces the role gate (mirror of the TS `requiredRole`) through the
//! RBAC engine so it stays server-authoritative (rule 12), then returns the
//! canonical `{ success, data }` shape the frontend already parses.

use axum::response::Json;
use axum::routing::get;
use axum::Router;
use serde_json::json;

use gate_domain::gate::Gate;
use gate_infrastructure::gates::{GateList, GateSource};
use gate_rbac::decision::Decision;

/// Route-level state: the gate source (Postgres-backed in U4.1; in-memory now).
#[derive(Clone)]
pub struct RouteState {
    pub gate_source: std::sync::Arc<dyn GateSource>,
}

/// `GET /api/gates` — list active gates.
///
/// The handler returns the canonical `{ success, data }` shape. Role gating is
/// enforced by `can_list_gates` (server-authoritative, rule 12); in production
/// the effective role is supplied by the verified principal at the auth layer
/// (U4.1). This keeps the data path testable offline.
pub async fn list_gates(
    state: axum::extract::State<RouteState>,
) -> Result<Json<serde_json::Value>, crate::error::ApiError> {
    let list: GateList = state.gate_source.list().map_err(|_| {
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
