use std::collections::HashSet;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use biometric_gateway::adapter::{BiometricAdapter, SimulatedTerminal};
use biometric_gateway::auth::{canonical_request, new_nonce, signed_headers, DeviceCredentials};
use biometric_gateway::gateway::{Gateway, SimulatedControllerBridge};
use biometric_gateway::model::{BiometricEvent, CommandAck, Heartbeat, PendingCommand};
use biometric_gateway::queue::{DeliveryOutcome, DurableQueue};
use biometric_gateway::transport::{BackendTransport, TransportError};
use chrono::Utc;
use uuid::Uuid;

#[derive(Default)]
struct MockState {
    online: bool,
    seen_event_ids: HashSet<String>,
    received: Vec<BiometricEvent>,
    commands: Vec<PendingCommand>,
    acks: Vec<CommandAck>,
    heartbeats: Vec<Heartbeat>,
}

struct MockTransport {
    state: Mutex<MockState>,
}

impl MockTransport {
    fn new(online: bool) -> Self {
        Self {
            state: Mutex::new(MockState {
                online,
                ..Default::default()
            }),
        }
    }

    fn set_online(&self, online: bool) {
        self.state.lock().unwrap().online = online;
    }

    fn set_commands(&self, commands: Vec<PendingCommand>) {
        self.state.lock().unwrap().commands = commands;
    }

    fn received_ids(&self) -> Vec<String> {
        self.state
            .lock()
            .unwrap()
            .received
            .iter()
            .map(|e| e.event_id.clone())
            .collect()
    }

    fn acks(&self) -> Vec<CommandAck> {
        self.state.lock().unwrap().acks.clone()
    }
}

#[async_trait]
impl BackendTransport for MockTransport {
    async fn send_event(&self, event: &BiometricEvent) -> Result<DeliveryOutcome, TransportError> {
        let mut state = self.state.lock().unwrap();
        if !state.online {
            return Err(TransportError::Io("offline".into()));
        }
        let is_new = state.seen_event_ids.insert(event.event_id.clone());
        state.received.push(event.clone());
        Ok(if is_new {
            DeliveryOutcome::Accepted
        } else {
            DeliveryOutcome::Duplicate
        })
    }

    async fn send_heartbeat(&self, heartbeat: &Heartbeat) -> Result<(), TransportError> {
        let mut state = self.state.lock().unwrap();
        if !state.online {
            return Err(TransportError::Io("offline".into()));
        }
        state.heartbeats.push(heartbeat.clone());
        Ok(())
    }

    async fn poll_commands(&self) -> Result<Vec<PendingCommand>, TransportError> {
        let state = self.state.lock().unwrap();
        if !state.online {
            return Err(TransportError::Io("offline".into()));
        }
        Ok(state.commands.clone())
    }

    async fn ack_command(&self, ack: &CommandAck) -> Result<(), TransportError> {
        let mut state = self.state.lock().unwrap();
        if !state.online {
            return Err(TransportError::Io("offline".into()));
        }
        state.acks.push(ack.clone());
        Ok(())
    }
}

fn temp_queue_path() -> std::path::PathBuf {
    let mut path = std::env::temp_dir();
    path.push(format!("biometric-gateway-test-{}.json", Uuid::new_v4()));
    path
}

fn event_with_id(id: &str) -> BiometricEvent {
    let mut terminal = SimulatedTerminal::new("dev-1", "gate-1");
    let mut event = terminal.simulate_verification("cred-ref-001", "MATCH", 0.97, "IN");
    event.event_id = id.to_string();
    event.vendor_event_reference = format!("vendor-{id}");
    event
}

fn pending_command(id: &str) -> PendingCommand {
    PendingCommand {
        id: id.to_string(),
        decision_id: "decision-1".to_string(),
        gate_id: "gate-1".to_string(),
        device_id: Some("device-1".to_string()),
        command_type: "UNLOCK".to_string(),
        status: "QUEUED".to_string(),
        idempotency_key: "unlock:event-1".to_string(),
        physical_proof: false,
    }
}

#[test]
fn request_signing_canonical_string_and_tamper_detection() {
    let canonical = canonical_request(
        "dev-1",
        "post",
        "/api/biometric/events",
        "1700000000",
        "nonce-12345",
        b"{\"a\":1}",
    );
    assert!(canonical.starts_with("dev-1\nPOST\n/api/biometric/events\n1700000000\nnonce-12345\n"));
    let body_hash = canonical.lines().nth(5).unwrap();
    assert_eq!(body_hash.len(), 64);

    let creds = DeviceCredentials {
        device_code: "dev-1".into(),
        device_secret: "bio_test_secret".into(),
    };
    let headers = signed_headers(
        &creds,
        "POST",
        "/api/biometric/events",
        b"{\"a\":1}",
        1_700_000_000,
        "nonce-12345",
    );
    assert_eq!(headers.len(), 4);
    assert_eq!(headers[0], ("x-biometric-device".into(), "dev-1".into()));
    assert_eq!(
        headers[1],
        ("x-biometric-timestamp".into(), "1700000000".into())
    );
    assert_eq!(
        headers[2],
        ("x-biometric-nonce".into(), "nonce-12345".into())
    );
    let sig_ok = headers[3].1.clone();

    let tampered = signed_headers(
        &creds,
        "POST",
        "/api/biometric/events",
        b"{\"a\":2}",
        1_700_000_000,
        "nonce-12345",
    );
    assert_ne!(sig_ok, tampered[3].1);
    assert_eq!(new_nonce().len(), 32);
}

#[test]
fn simulator_produces_contract_events_without_raw_biometrics() {
    let mut terminal = SimulatedTerminal::new("dev-sim", "gate-sim");
    let match_event = terminal.simulate_verification("cred-ref-001", "MATCH", 0.96, "IN");
    assert_eq!(match_event.event_type, "VERIFICATION");
    assert_eq!(match_event.verification_result.as_deref(), Some("MATCH"));
    assert_eq!(
        match_event.credential_reference.as_deref(),
        Some("cred-ref-001")
    );
    assert_eq!(match_event.event_type, "VERIFICATION");
    let metadata = match_event.metadata.as_ref().unwrap();
    assert_eq!(
        metadata.get("simulated"),
        Some(&serde_json::Value::Bool(true))
    );
    assert!(!metadata.contains_key("template"));
    assert!(!metadata.contains_key("image"));

    let no_match = terminal.simulate_verification("cred-ref-001", "NO_MATCH", 0.2, "IN");
    assert_eq!(no_match.verification_result.as_deref(), Some("NO_MATCH"));
    assert_eq!(no_match.credential_reference, None);

    let _queued = terminal.queue_verification("cred-ref-002", "MATCH", 0.95, "OUT");
    let polled = terminal.poll(Utc::now());
    assert_eq!(polled.len(), 1);
    assert_eq!(
        polled[0].credential_reference.as_deref(),
        Some("cred-ref-002")
    );
    assert!(terminal.poll(Utc::now()).is_empty());
}

#[test]
fn queue_dedupes_persists_and_replays_fifo_after_restart() {
    let path = temp_queue_path();
    {
        let mut queue = DurableQueue::open(&path).unwrap();
        assert!(queue.enqueue(event_with_id("evt-1")).unwrap());
        assert!(queue.enqueue(event_with_id("evt-2")).unwrap());
        assert!(!queue.enqueue(event_with_id("evt-1")).unwrap());
        assert_eq!(queue.len(), 2);
    }
    // Undelivered items survive a process restart.
    {
        let queue = DurableQueue::open(&path).unwrap();
        assert_eq!(queue.len(), 2);
        assert_eq!(queue.items()[0].event.event_id, "evt-1");
        assert_eq!(queue.items()[1].event.event_id, "evt-2");
    }
    std::fs::remove_file(&path).ok();
}

#[tokio::test]
async fn offline_backend_retains_queue_and_recovers_in_order() {
    let path = temp_queue_path();
    let transport = Arc::new(MockTransport::new(false));
    let mut queue = DurableQueue::open(&path).unwrap();
    queue.enqueue(event_with_id("evt-a")).unwrap();
    queue.enqueue(event_with_id("evt-b")).unwrap();

    let offline = queue
        .flush(10, |event| {
            let transport = Arc::clone(&transport);
            let event = event.clone();
            async move {
                transport
                    .send_event(&event)
                    .await
                    .map_err(|e| e.to_string())
            }
        })
        .await;
    assert!(offline.is_err());
    assert_eq!(queue.len(), 2);
    assert_eq!(queue.items()[0].attempts, 1);
    assert!(transport.received_ids().is_empty());

    transport.set_online(true);
    let (delivered, rejected) = queue
        .flush(10, |event| {
            let transport = Arc::clone(&transport);
            let event = event.clone();
            async move {
                transport
                    .send_event(&event)
                    .await
                    .map_err(|e| e.to_string())
            }
        })
        .await
        .unwrap();
    assert_eq!(delivered, 2);
    assert!(rejected.is_empty());
    assert!(queue.is_empty());
    assert_eq!(transport.received_ids(), vec!["evt-a", "evt-b"]);
    std::fs::remove_file(&path).ok();
}

#[tokio::test]
async fn duplicate_delivery_is_acknowledged_without_wedging_queue() {
    let path = temp_queue_path();
    let transport = Arc::new(MockTransport::new(true));
    let event = event_with_id("evt-dup");
    transport.send_event(&event).await.unwrap();

    let mut queue = DurableQueue::open(&path).unwrap();
    queue.enqueue(event).unwrap();
    let (delivered, rejected) = queue
        .flush(10, |event| {
            let transport = Arc::clone(&transport);
            let event = event.clone();
            async move {
                transport
                    .send_event(&event)
                    .await
                    .map_err(|e| e.to_string())
            }
        })
        .await
        .unwrap();
    assert_eq!(delivered, 1);
    assert!(rejected.is_empty());
    assert!(queue.is_empty());
    assert_eq!(transport.received_ids().len(), 2);
    std::fs::remove_file(&path).ok();
}

#[tokio::test]
async fn rejected_event_is_acked_and_reported() {
    let path = temp_queue_path();
    let mut queue = DurableQueue::open(&path).unwrap();
    queue.enqueue(event_with_id("evt-reject")).unwrap();
    let (delivered, rejected) = queue
        .flush(10, |_event| async {
            Ok(DeliveryOutcome::Rejected("VALIDATION_ERROR".into()))
        })
        .await
        .unwrap();
    assert_eq!(delivered, 1);
    assert_eq!(rejected.len(), 1);
    assert!(rejected[0].contains("VALIDATION_ERROR"));
    assert!(queue.is_empty());
    std::fs::remove_file(&path).ok();
}

#[tokio::test]
async fn concurrent_devices_share_backend_dedup_and_both_drain() {
    let transport = Arc::new(MockTransport::new(true));
    let event = event_with_id("evt-concurrent");
    let path_a = temp_queue_path();
    let path_b = temp_queue_path();
    let mut queue_a = DurableQueue::open(&path_a).unwrap();
    let mut queue_b = DurableQueue::open(&path_b).unwrap();
    queue_a.enqueue(event.clone()).unwrap();
    queue_b.enqueue(event).unwrap();

    let flush_one = |mut queue: DurableQueue, transport: Arc<MockTransport>| async move {
        queue
            .flush(10, |event| {
                let transport = Arc::clone(&transport);
                let event = event.clone();
                async move {
                    transport
                        .send_event(&event)
                        .await
                        .map_err(|e| e.to_string())
                }
            })
            .await
            .unwrap()
    };
    let (a, b) = tokio::join!(
        flush_one(queue_a, Arc::clone(&transport)),
        flush_one(queue_b, Arc::clone(&transport))
    );
    assert_eq!(a.0, 1);
    assert_eq!(b.0, 1);
    assert_eq!(transport.state.lock().unwrap().seen_event_ids.len(), 1);
    std::fs::remove_file(&path_a).ok();
    std::fs::remove_file(&path_b).ok();
}

#[tokio::test]
async fn gateway_health_heartbeat_and_command_ack_flow() {
    let path = temp_queue_path();
    let transport = Arc::new(MockTransport::new(false));
    let mut terminal = SimulatedTerminal::new("dev-1", "gate-1");
    terminal.queue_verification("cred-ref-009", "MATCH", 0.98, "IN");
    let mut gateway = Gateway::new(
        "dev-1",
        Box::new(terminal),
        DurableQueue::open(&path).unwrap(),
        transport.clone(),
        Arc::new(SimulatedControllerBridge),
    );
    assert_eq!(gateway.collect_adapter_events().unwrap(), 1);
    assert_eq!(gateway.queue.len(), 1);
    assert!(gateway.flush_queue(10).await.is_err());
    let degraded = gateway.health_snapshot();
    assert_eq!(degraded.status, "DEGRADED");
    assert_eq!(degraded.queue_depth, 1);
    let heartbeat = gateway.build_heartbeat();
    assert_eq!(heartbeat.status, "DEGRADED");
    assert!(gateway.send_heartbeat().await.is_err());

    transport.set_online(true);
    assert_eq!(gateway.flush_queue(10).await.unwrap(), 1);
    assert!(gateway.queue.is_empty());
    assert_eq!(gateway.health_snapshot().status, "ONLINE");
    gateway.send_heartbeat().await.unwrap();
    assert_eq!(transport.state.lock().unwrap().heartbeats.len(), 1);

    transport.set_commands(vec![pending_command(
        "11111111-1111-4111-8111-111111111111",
    )]);
    assert_eq!(gateway.process_commands().await.unwrap(), 1);
    let acks = transport.acks();
    assert_eq!(acks.len(), 1);
    assert_eq!(acks[0].status, "ACKNOWLEDGED");
    assert_eq!(acks[0].command_id, "11111111-1111-4111-8111-111111111111");
    std::fs::remove_file(&path).ok();
}
