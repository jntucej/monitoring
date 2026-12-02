//! Integration: boot the router, hit /api/health via tower.
//! This is the "is the health surface alive?" gate.

use tower::ServiceExt;

use gate_infrastructure::config::Config;

#[tokio::test]
async fn health_serves_ok() {
    let app = gate_interfaces::app(&Config::default());
    let resp = app
        .oneshot(
            axum::http::Request::builder()
                .uri("/api/health")
                .body(axum::body::Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), axum::http::StatusCode::OK);
}

// `GET /api/gates` contract test: the Rust route must emit the exact
// `{ success: true, data: [...] }` shape the frontend parses.

use gate_infrastructure::gates::MemoryGateSource;
use gate_interfaces::routes::{domain_router, RouteState};

#[tokio::test]
async fn gates_list_contract_matches_frontend() {
    let src = MemoryGateSource::new(vec![gate_domain::gate::Gate {
        id: 1,
        gate_code: "G1".into(),
        name: "Main".into(),
        location: "East".into(),
        gate_type: "main".into(),
        is_active: true,
    }]);
    let state = RouteState {
        gate_source: std::sync::Arc::new(src),
    };
    let app = domain_router().with_state(state);

    let resp = app
        .oneshot(
            axum::http::Request::builder()
                .uri("/api/gates")
                .body(axum::body::Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), axum::http::StatusCode::OK);

    let body: serde_json::Value = serde_json::from_slice(
        axum::body::to_bytes(resp.into_body(), usize::MAX)
            .await
            .unwrap()
            .as_ref(),
    )
    .unwrap();
    assert_eq!(body["success"], true);
    assert_eq!(body["data"][0]["gateCode"], "G1");
    assert_eq!(body["data"][0]["isActive"], true);
}
