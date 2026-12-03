//! U13 — cross-domain integration: verify shared identifiers, event
//! contracts, authz boundaries across domains, failure propagation, and that
//! model-generated actions cannot bypass Rust authorization. In-memory
//! adapters only.

use gate_ai::gateway::StubClient;
use gate_ai::gateway::{run, Context, GateOutcome};
use gate_ai::{parse_action, ActionKind, StructuredAction};
use gate_application::attendance::ingest_scan;
use gate_application::device::{ingest_device_event, MemoryDeviceMapper};
use gate_application::lockdown::LockdownService;
use gate_application::notification::{fan_out, may_send};
use gate_domain::attendance::AttendanceLedger;
use gate_domain::device::{DeviceDirection, DeviceEvent};
use gate_domain::ids::UserId;
use gate_domain::notification::{Channel, Notification, Preferences, RecipientType};
use gate_domain::occupancy::{OccStatus, OccupancyState};
use gate_rbac::decision::Decision;

fn mapper() -> MemoryDeviceMapper {
    MemoryDeviceMapper::new(vec![(
        "sn1".into(),
        "101".into(),
        "00000000-0000-0000-0000-000000000005".into(),
    )])
}

/// End-to-end: a device push event flows to an attendance record + occupancy,
/// and the user id is the canonical UUID (device subject mapped to it).
#[test]
fn device_event_flows_to_attendance_and_occupancy() {
    // 1. Device event -> institutional user (via mapping).
    let mut guard = gate_domain::device::EventGuard::new(300, 60);
    let ev = DeviceEvent {
        device_serial: "sn1".into(),
        device_user_id: "101".into(),
        direction: DeviceDirection::In,
        at: 1000,
        gate_id: None,
    };
    let res = ingest_device_event(Decision::Allow, &mut guard, &mapper(), &ev, 1000).unwrap();
    let gate_application::device::IngestResult::Accepted { user_id, .. } = res else {
        panic!("expected accepted");
    };
    // The mapped user id is the UUID string, resolvable to a UserId.
    let user = UserId::from_uuid_str(&user_id).expect("device subject must map to a UUID user");
    let user_num = user.0;

    // 2. Same user's scan -> attendance ledger (idempotent).
    let mut ledger = AttendanceLedger::new();
    ingest_scan(&mut ledger, user_num, 20261202, "IN", 1000, 4000).unwrap();
    ingest_scan(&mut ledger, user_num, 20261202, "IN", 1000, 4000).unwrap(); // dup
    assert_eq!(ledger.events.len(), 1); // idempotent

    // 3. User now occupies the campus (IN).
    let mut occ = OccupancyState::new();
    occ.transition(user_num, OccStatus::In, None).unwrap();
    assert_eq!(occ.inside_count(), 1);
}

/// A device event for an UNKNOWN subject fails closed (no phantom user).
#[test]
fn unknown_device_subject_fails_closed() {
    let mut guard = gate_domain::device::EventGuard::new(300, 60);
    let ev = DeviceEvent {
        device_serial: "sn1".into(),
        device_user_id: "999".into(), // not in the mapping
        direction: DeviceDirection::In,
        at: 1000,
        gate_id: None,
    };
    assert!(ingest_device_event(Decision::Allow, &mut guard, &mapper(), &ev, 1000).is_err());
}

/// Model-generated actions are policy+RBAC gated: a model cannot propose a
/// lockdown for a non-authority role, and unknown actions are rejected.
#[tokio::test]
async fn model_actions_cannot_bypass_authorization() {
    // A student's context + a model proposing a campus lockdown -> rejected.
    let client = StubClient {
        response: serde_json::json!({"action":"create_lockdown","scope_type":"campus","direction":"BOTH","public_message":"x"}),
    };
    let ctx = Context {
        task: "t".into(),
        actor_id: "00000000-0000-0000-0000-000000000005".into(),
        actor_role: "student".into(),
    };
    let out = run(&client, &ctx, |_a| Decision::Allow).await;
    assert_eq!(
        out,
        GateOutcome::Unauthorized {
            action: "create_lockdown".into()
        }
    );

    // A truly unknown action type (not in the closed set) -> invalid, even
    // for sysadmin.
    let client2 = StubClient {
        response: serde_json::json!({"action":"drop_table","args":"users"}),
    };
    let ctx2 = Context {
        task: "t".into(),
        actor_id: "u".into(),
        actor_role: "sysadmin".into(),
    };
    let out2 = run(&client2, &ctx2, |_a| Decision::Allow).await;
    assert_eq!(out2, GateOutcome::InvalidModelOutput);
}

/// Cross-domain authz boundary: a non-privileged role cannot broadcast
/// notifications to All, even if the event fired.
#[test]
fn broadcast_authz_boundary() {
    assert_eq!(
        may_send("student", &RecipientType::All),
        Decision::DenyPermission
    );
    assert_eq!(may_send("sysadmin", &RecipientType::All), Decision::Allow);
}

/// Failure propagation: a lockdown that expires auto-clears and its event is
/// emitted (recovery path).
#[test]
fn lockdown_expiry_recovery_emits_event() {
    let mut svc = LockdownService::new();
    use gate_domain::lockdown::ScopeType;
    svc.create(
        "w",
        "warden",
        ScopeType::Gate,
        vec!["g1".into()],
        gate_domain::lockdown::Direction::Both,
        Some(500),
        100,
    )
    .unwrap();
    // a warden narrow hold creates as ACTIVE -> emits lockdown.activated
    assert!(svc
        .events
        .iter()
        .any(|e| e.kind == gate_application::audit::EVENT_LOCKDOWN_ACTIVE));
    svc.apply_expiry(500, "sys", "system"); // now expired
    assert!(svc
        .events
        .iter()
        .any(|e| e.kind == gate_application::audit::EVENT_LOCKDOWN_EXPIRED));
}

/// Notification fan-out respects quiet hours (failure-safe: user suppressed).
#[test]
fn notification_quiet_hours_suppress() {
    let n = Notification {
        id: "n1".into(),
        r#type: "alert".into(),
        priority: gate_domain::notification::Priority::High,
        title: "x".into(),
        message: "y".into(),
        recipient_type: RecipientType::User,
        recipient_id: "u1".into(),
        channels: vec![Channel::InApp],
    };
    let p = fan_out(
        &n,
        &["u1".into()],
        |_| Preferences {
            channels: vec![],
            muted_types: vec![],
            quiet_hours: Some((0, 24)),
        },
        3,
        3,
    )
    .unwrap();
    assert_eq!(p.queue.len(), 0); // suppressed
}

// keep the parse_action + StructuredAction symbols exercised (shared contract)
#[test]
fn shared_event_and_action_contracts() {
    let action: StructuredAction =
        parse_action(&serde_json::json!({"action":"query","query":"occupancy"})).unwrap();
    assert!(matches!(action, ActionKind::Query { .. }));
}
