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
        auth: None,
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

// Auth enforcement: when the chain is configured, no/invalid token is 401 and a
// disallowed role is 403; an allowed role with a valid token succeeds.

use gate_infrastructure::auth::{parse_key_ring, sign_access_token};
use gate_interfaces::chain::ChainConfig;

const SECRET: &str = "test-secret-key-0123456789abcdef0123";

fn gated_app(role: &str) -> axum::Router {
    let src = MemoryGateSource::new(vec![]);
    let chain = ChainConfig {
        key_ring: parse_key_ring(&format!("auth-v1:{SECRET}")).unwrap(),
        present_device: None,
        fixed_clock: Some(1000),
    };
    let state = RouteState {
        gate_source: std::sync::Arc::new(src),
        auth: Some(chain),
    };
    let _ = role;
    domain_router().with_state(state)
}

async fn get_gates(app: axum::Router, bearer: Option<&str>) -> axum::http::StatusCode {
    let mut req = axum::http::Request::builder().uri("/api/gates");
    if let Some(t) = bearer {
        req = req.header(axum::http::header::AUTHORIZATION, format!("Bearer {t}"));
    }
    app.oneshot(req.body(axum::body::Body::empty()).unwrap())
        .await
        .unwrap()
        .status()
}

#[tokio::test]
async fn gates_requires_token_when_chain_configured() {
    assert_eq!(
        get_gates(gated_app("admin"), None).await,
        axum::http::StatusCode::UNAUTHORIZED
    );
}

#[tokio::test]
async fn gates_rejects_invalid_token() {
    assert_eq!(
        get_gates(gated_app("admin"), Some("not-a-jwt")).await,
        axum::http::StatusCode::UNAUTHORIZED
    );
}

#[tokio::test]
async fn gates_allows_allowed_role() {
    let tok = sign_access_token("auth-v1", SECRET.as_bytes(), "u1", "admin", None, 3600, 1000)
        .unwrap();
    assert_eq!(
        get_gates(gated_app("admin"), Some(&tok)).await,
        axum::http::StatusCode::OK
    );
}

#[tokio::test]
async fn gates_forbids_disallowed_role() {
    let tok = sign_access_token(
        "auth-v1",
        SECRET.as_bytes(),
        "u2",
        "student",
        None,
        3600,
        1000,
    )
    .unwrap();
    assert_eq!(
        get_gates(gated_app("student"), Some(&tok)).await,
        axum::http::StatusCode::FORBIDDEN
    );
}
