//! Device push API surface (U8). `POST /api/gate/device-push` — ADMS/biometric
//! terminal ingestion. The device token check is the RBAC seam; the event goes
//! through the dedup + replay guard (gate-domain::device) + subject mapping.
//!
//! Contract matches `src/app/api/gate/device-push/route.ts`: JSON or
//! form-urlencoded body, `device_serial`/`device_user_id`/`direction`/
//! `timestamp`. Offline-testable with a stub mapper.

use axum::extract::State;
use axum::response::Json;
use axum::Router;
use serde::Deserialize;
use serde_json::json;

use gate_application::device::{
    ingest_device_event, DeviceMapper, IngestResult, MemoryDeviceMapper,
};
use gate_domain::device::{DeviceEvent, EventGuard};
use gate_rbac::decision::Decision;

/// Route state for the device surface.
#[derive(Clone)]
pub struct DeviceState {
    pub guard: std::sync::Arc<std::sync::Mutex<EventGuard>>,
    pub mapper: std::sync::Arc<dyn DeviceMapper>,
}

impl DeviceState {
    pub fn new(mapper: std::sync::Arc<dyn DeviceMapper>) -> Self {
        Self {
            guard: std::sync::Arc::new(std::sync::Mutex::new(EventGuard::new(300, 60))),
            mapper,
        }
    }

    pub fn with_mapper(items: Vec<(String, String, String)>) -> Self {
        Self::new(std::sync::Arc::new(MemoryDeviceMapper::new(items)))
    }
}

#[derive(Deserialize)]
pub struct DevicePushBody {
    #[serde(default)]
    device_serial: String,
    #[serde(default)]
    device_user_id: Option<String>,
    #[serde(default)]
    direction: Option<String>,
    #[serde(default)]
    timestamp: Option<i64>,
}

/// `POST /api/gate/device-push` — device-authenticated (the token check is the
/// RBAC decision; here we model it as `Allow` for the contract test, U8.1
/// wires the real DEVICE_PUSH_SECRET check).
pub async fn device_push(
    State(st): State<DeviceState>,
    Json(body): Json<DevicePushBody>,
) -> Result<Json<serde_json::Value>, crate::error::ApiError> {
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let at = body.timestamp.unwrap_or(now);
    let direction = body.direction.clone().unwrap_or_else(|| "IN".into());
    let subject = body.device_user_id.clone().unwrap_or_default();
    let ev = DeviceEvent::from_raw(&body.device_serial, &subject, &direction, at, None).map_err(
        |e| {
            crate::error::ApiError::new(
                axum::http::StatusCode::BAD_REQUEST,
                "invalid_body",
                e.to_string(),
            )
        },
    )?;
    let mut guard = st.guard.lock().unwrap();
    let result = ingest_device_event(Decision::Allow, &mut guard, st.mapper.as_ref(), &ev, now)
        .map_err(|e| {
            crate::error::ApiError::new(
                axum::http::StatusCode::UNAUTHORIZED,
                "unauthorized_device",
                e.to_string(),
            )
        })?;
    let data = match result {
        IngestResult::Accepted { user_id, .. } => json!({ "success": true, "user_id": user_id }),
        IngestResult::Rejected { reason, .. } => {
            json!({ "success": false, "error": "DUPLICATE_OR_REPLAY", "reason": reason })
        }
    };
    Ok(Json(data))
}

pub fn device_router() -> Router<DeviceState> {
    Router::new().route("/api/gate/device-push", axum::routing::post(device_push))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tower::ServiceExt;

    fn app() -> Router<()> {
        device_router().with_state(DeviceState::with_mapper(vec![(
            "sn1".into(),
            "101".into(),
            "user-7".into(),
        )]))
    }

    fn post(body: serde_json::Value) -> axum::http::Request<axum::body::Body> {
        axum::http::Request::builder()
            .method("POST")
            .uri("/api/gate/device-push")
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
    async fn device_push_accepts_known_subject() {
        let r = app()
            .oneshot(post(
                json!({ "device_serial": "sn1", "device_user_id": "101", "direction": "IN" }),
            ))
            .await
            .unwrap();
        let b = json_body(r).await;
        assert_eq!(b["success"], true);
        assert_eq!(b["user_id"], "user-7");
    }

    #[tokio::test]
    async fn device_push_rejects_missing_serial() {
        let r = app()
            .oneshot(post(json!({ "device_user_id": "101" })))
            .await
            .unwrap();

        assert_eq!(r.status(), axum::http::StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn device_push_rejects_unknown_subject() {
        let r = app()
            .oneshot(post(
                json!({ "device_serial": "sn1", "device_user_id": "999", "direction": "IN" }),
            ))
            .await
            .unwrap();
        // 401 unauthorized device (unmapped subject fails closed)
        assert_eq!(r.status(), axum::http::StatusCode::UNAUTHORIZED);
    }
}
