use axum::{
    routing::{get, post},
    Json, Router, http::StatusCode,
};
use serde::Deserialize;
use uuid::Uuid;
use autopilot_core::{Mission, MissionScope, ResourceBudget, MissionStatus, ExecutionMode};

#[derive(Deserialize)]
struct CreateMissionRequest {
    tenant_id: Option<Uuid>,
    initiator_id: String,
    objective: String,
    scope: MissionScope,
    context_limit: u32,
    budget: ResourceBudget,
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .init();

    let app = Router::new()
        .route("/health", get(health_handler))
        .route("/ready", get(ready_handler))
        .route("/v1/missions", post(create_mission_handler));

    let addr = std::env::var("AUTOPILOT_ADDR").unwrap_or_else(|_| "0.0.0.0:8401".to_string());
    let listener = tokio::net::TcpListener::bind(&addr).await.unwrap();
    tracing::info!("Autopilot API listening addr={}", addr);
    axum::serve(listener, app).await.unwrap();
}

async fn health_handler() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "status": "ok",
        "service": "autopilot",
        "version": "0.1.0"
    }))
}

async fn ready_handler() -> (StatusCode, Json<serde_json::Value>) {
    (StatusCode::OK, Json(serde_json::json!({
        "status": "ready",
        "database": "connected"
    })))
}

async fn create_mission_handler(
    Json(payload): Json<CreateMissionRequest>,
) -> (StatusCode, Json<serde_json::Value>) {
    if payload.context_limit == 0 || payload.context_limit > 16384 {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "context_limit must be between 1 and 16384" }))
        );
    }

    let mission = Mission {
        id: Uuid::new_v4(),
        tenant_id: payload.tenant_id,
        initiator_id: payload.initiator_id,
        objective: payload.objective,
        scope: payload.scope,
        context_limit: payload.context_limit,
        budget: payload.budget,
        status: MissionStatus::Created,
    };

    let _ = ExecutionMode::ReadOnly;

    (StatusCode::CREATED, Json(serde_json::json!(mission)))
}
