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
