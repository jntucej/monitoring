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
        is_online: false,
    }]);
    let state = RouteState::with_source(std::sync::Arc::new(src));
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
    assert_eq!(
        body["data"][0]["id"],
        "00000000-0000-0000-0000-000000000001"
    );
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
    let state = RouteState::with_source(std::sync::Arc::new(src)).with_auth(Some(chain));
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
    let tok = sign_access_token(
        "auth-v1",
        SECRET.as_bytes(),
        "u1",
        "admin",
        None,
        3600,
        1000,
    )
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

// ── Presence: real roster contract + role enforcement ────────────────────────

use gate_infrastructure::presence::{
    MemoryPresenceSource, PresencePerson, PresenceSnapshot, SplitRow,
};

fn presence_snapshot() -> PresenceSnapshot {
    let people = vec![
        PresencePerson {
            id: "11111111-1111-1111-1111-111111111111".into(),
            name: "Aarav Mehta".into(),
            unique_id: "2711201".into(),
            role: "student".into(),
            branch_key: "CSE".into(),
            branch_label: "CSE".into(),
            hostel_block: Some("BOYS-2".into()),
            campus_state: "IN".into(),
            in_class_today: false,
            is_hostel_student: true,
        },
        PresencePerson {
            id: "22222222-2222-2222-2222-222222222222".into(),
            name: "Dr. N. Reddy".into(),
            unique_id: "FAC-104".into(),
            role: "faculty".into(),
            branch_key: "CSE".into(),
            branch_label: "CSE".into(),
            hostel_block: None,
            campus_state: "OUT".into(),
            in_class_today: false,
            is_hostel_student: false,
        },
    ];
    PresenceSnapshot::assemble(
        vec![SplitRow {
            key: "CSE".into(),
            label: "CSE".into(),
            inside: 1,
            outside: 1,
            unknown: 0,
            total: 2,
        }],
        vec![],
        people,
        "2026-12-09T09:00:00.000Z".into(),
    )
}

fn presence_state(with_auth: bool) -> RouteState {
    let chain = ChainConfig {
        key_ring: parse_key_ring(&format!("auth-v1:{SECRET}")).unwrap(),
        present_device: None,
        fixed_clock: Some(1000),
    };
    let state = RouteState::memory().with_presence(std::sync::Arc::new(MemoryPresenceSource::new(
        presence_snapshot(),
    )));
    if with_auth {
        state.with_auth(Some(chain))
    } else {
        state
    }
}

async fn get_path(app: axum::Router, uri: &str, bearer: Option<&str>) -> axum::http::StatusCode {
    let mut req = axum::http::Request::builder().uri(uri);
    if let Some(t) = bearer {
        req = req.header(axum::http::header::AUTHORIZATION, format!("Bearer {t}"));
    }
    app.oneshot(req.body(axum::body::Body::empty()).unwrap())
        .await
        .unwrap()
        .status()
}

#[tokio::test]
async fn presence_requires_token_when_chain_configured() {
    let app = domain_router().with_state(presence_state(true));
    assert_eq!(
        get_path(app, "/api/admin/presence", None).await,
        axum::http::StatusCode::UNAUTHORIZED
    );
}

#[tokio::test]
async fn presence_forbids_unlisted_role() {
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
    let app = domain_router().with_state(presence_state(true));
    assert_eq!(
        get_path(app, "/api/admin/presence", Some(&tok)).await,
        axum::http::StatusCode::FORBIDDEN
    );
}

#[tokio::test]
async fn presence_allows_principal_and_returns_real_roster() {
    let tok = sign_access_token(
        "auth-v1",
        SECRET.as_bytes(),
        "33333333-3333-3333-3333-333333333333",
        "principal",
        None,
        3600,
        1000,
    )
    .unwrap();
    let app = domain_router().with_state(presence_state(true));
    let resp = app
        .oneshot(
            axum::http::Request::builder()
                .uri("/api/admin/presence")
                .header(axum::http::header::AUTHORIZATION, format!("Bearer {tok}"))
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
    assert_eq!(body["data"]["byBranch"][0]["key"], "CSE");
    assert_eq!(body["data"]["totals"]["inside"], 1);
    assert_eq!(body["data"]["people"][0]["unique_id"], "2711201");
    assert_eq!(body["data"]["people"][0]["in_class_today"], false);
    assert_eq!(
        body["data"]["atRisk"]["counts"]["in_hostel_not_in_class"],
        1
    );
    assert_eq!(
        body["data"]["atRisk"]["in_hostel_not_in_class"][0]["name"],
        "Aarav Mehta"
    );
}

// ── SSE: the stream emits the connected frame, then live published events ────

use futures::StreamExt;
use gate_events::Bus;

#[tokio::test]
async fn gate_stream_emits_connected_then_live_events() {
    let bus = std::sync::Arc::new(Bus::new(64));
    let state = RouteState::memory().with_bus(bus.clone());
    let app = domain_router().with_state(state);

    let resp = app
        .oneshot(
            axum::http::Request::builder()
                .uri("/api/gate/stream")
                .body(axum::body::Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(resp.status(), axum::http::StatusCode::OK);

    let mut stream = resp.into_body().into_data_stream();
    let first = tokio::time::timeout(std::time::Duration::from_secs(2), stream.next())
        .await
        .expect("connected frame arrived")
        .expect("stream yielded")
        .expect("no body error");
    let first = String::from_utf8_lossy(&first);
    assert!(first.contains("event: connected"), "first frame: {first}");

    // A real event published on the bus reaches the open stream.
    bus.publish(
        Some("gate_status".into()),
        serde_json::json!({
            "type": "gate_status",
            "gates": [{ "gateId": "g1", "status": "active", "recentScans": 4 }],
            "totalActive": 1,
            "totalScans": 4
        }),
        1000,
    );

    let second = tokio::time::timeout(std::time::Duration::from_secs(2), stream.next())
        .await
        .expect("live frame arrived")
        .expect("stream yielded")
        .expect("no body error");
    let second = String::from_utf8_lossy(&second);
    assert!(
        second.contains("event: gate_status"),
        "second frame: {second}"
    );
    assert!(
        second.contains("\"gateId\":\"g1\""),
        "second frame: {second}"
    );
}
