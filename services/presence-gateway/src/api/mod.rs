use axum::{routing::get, Json, Router};
use serde_json::json;

pub async fn health_handler() -> Json<serde_json::Value> {
    Json(json!({
        "status": "healthy",
        "service": "presence-gateway",
        "timestamp": chrono::Utc::now().to_rfc3339()
    }))
}

pub fn create_router() -> Router {
    Router::new()
        .route("/health", get(health_handler))
        .route("/api/presence/gateway/status", get(health_handler))
}
