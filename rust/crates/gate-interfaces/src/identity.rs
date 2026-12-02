//! Identity API surface (U9). `PATCH /api/sysadmin/users/:id/status` — a
//! role-gated lifecycle op. The RBAC authority is enforced server-side
//! (gate-application::identity::authority_for); the route only carries the
//! verified actor role (extracted at the auth layer, U9.1 wires it).
//!
//! Contract: `{ success, data: { user, invalidated_session } }` or 403.

use axum::extract::{Path, State};
use axum::response::Json;
use axum::Router;
use serde::Deserialize;
use serde_json::json;

use gate_application::identity::apply_identity_op;
use gate_domain::identity::{IdentityOp, IdentityStore};

/// Route state: in-memory identity store (U9.1 -> SQLx).
#[derive(Clone)]
pub struct IdentityState {
    pub store: std::sync::Arc<std::sync::Mutex<IdentityStore>>,
}

impl Default for IdentityState {
    fn default() -> Self {
        Self {
            store: std::sync::Arc::new(std::sync::Mutex::new(IdentityStore::new())),
        }
    }
}

#[derive(Deserialize)]
pub struct StatusPatch {
    op: String,
    #[serde(default)]
    new_role: Option<String>,
    /// The verified actor's role (U9.1 wires the real principal extractor).
    actor_role: String,
}

/// `PATCH /api/sysadmin/users/:id/status`
pub async fn patch_user_status(
    State(st): State<IdentityState>,
    Path(id): Path<u64>,
    Json(body): Json<StatusPatch>,
) -> Result<Json<serde_json::Value>, crate::error::ApiError> {
    let op = match body.op.to_uppercase().as_str() {
        "SUSPEND" => IdentityOp::Suspend,
        "REACTIVATE" | "ACTIVATE" => IdentityOp::Reactivate,
        "DISABLE" => IdentityOp::Disable,
        "DEPROVISION" => IdentityOp::Deprovision,
        "UNLOCK" => IdentityOp::Unlock,
        "CHANGEROLE" | "ROLE" => IdentityOp::ChangeRole,
        other => {
            return Ok(Json(
                json!({ "success": false, "error": "unknown_op", "op": other }),
            ));
        }
    };
    let mut store = st.store.lock().unwrap();
    match apply_identity_op(
        &mut store,
        id as u128,
        op,
        body.new_role.as_deref(),
        &body.actor_role,
    ) {
        Ok((user, invalidated)) => Ok(Json(json!({
            "success": true,
            "data": { "user": user, "invalidated_session": invalidated }
        }))),
        Err(gate_application::AppError::RbacDenied(_)) => Ok(Json(json!({
            "success": false, "error": "FORBIDDEN", "code": "insufficient_role"
        }))),
        Err(e) => Ok(Json(json!({
            "success": false, "error": "INVALID", "detail": e.to_string()
        }))),
    }
}

pub fn identity_router() -> Router<IdentityState> {
    Router::new().route(
        "/api/sysadmin/users/{id}/status",
        axum::routing::patch(patch_user_status),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use gate_domain::identity::AccountStatus;
    use tower::ServiceExt;

    fn app_with_user() -> Router<()> {
        let state = IdentityState::default();
        {
            let mut s = state.store.lock().unwrap();
            s.upsert(gate_domain::identity::User {
                user_id: 1,
                role: "student".into(),
                status: AccountStatus::Active,
                session_version: 0,
                email: "s@x.edu".into(),
                department_id: None,
                gate_id: None,
                supervised_gates: Vec::new(),
            });
        }
        identity_router().with_state(state)
    }

    fn patch(id: &str, body: serde_json::Value) -> axum::http::Request<axum::body::Body> {
        axum::http::Request::builder()
            .method("PATCH")
            .uri(format!("/api/sysadmin/users/{id}/status"))
            .header(axum::http::header::CONTENT_TYPE, "application/json")
            .body(axum::body::Body::from(body.to_string()))
            .unwrap()
    }

    async fn json_body(r: axum::response::Response) -> serde_json::Value {
        serde_json::from_slice(
            axum::body::to_bytes(r.into_body(), usize::MAX)
                .await
                .unwrap()
                .as_ref(),
        )
        .unwrap()
    }

    #[tokio::test]
    async fn sysadmin_can_suspend() {
        let r = app_with_user()
            .oneshot(patch(
                "1",
                json!({ "op": "suspend", "actor_role": "sysadmin" }),
            ))
            .await
            .unwrap();
        let b = json_body(r).await;
        assert_eq!(b["success"], true);
        assert_eq!(b["data"]["invalidated_session"], true);
    }

    #[tokio::test]
    async fn admin_cannot_change_role() {
        let r = app_with_user()
            .oneshot(patch(
                "1",
                json!({ "op": "role", "new_role": "faculty", "actor_role": "admin" }),
            ))
            .await
            .unwrap();
        let b = json_body(r).await;
        assert_eq!(b["success"], false);
        assert_eq!(b["error"], "FORBIDDEN");
    }

    #[tokio::test]
    async fn unknown_user_fails() {
        let r = app_with_user()
            .oneshot(patch(
                "999",
                json!({ "op": "suspend", "actor_role": "sysadmin" }),
            ))
            .await
            .unwrap();
        let b = json_body(r).await;
        assert_eq!(b["success"], false);
    }
}
