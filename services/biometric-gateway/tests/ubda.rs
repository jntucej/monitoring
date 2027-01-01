use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use biometric_gateway::adapter::BiometricAdapter;
use biometric_gateway::adapters::{
    register_simulated_vendors, simulated_acme_plugin, simulated_zyra_plugin,
    SimulatedAcmeFaceAdapter, SimulatedPollaraAdapter, SimulatedZyraFingerAdapter,
};
use biometric_gateway::core::adapter_registry::{AdapterPlugin, AdapterRegistry};
use biometric_gateway::core::capability_contract::{CapabilityPolicy, DeviceCapability};
use biometric_gateway::core::conformance::{run_adapter_conformance, ConformanceCase};
use biometric_gateway::core::device_contract::{DeviceDescriptor, DeviceModality, ProtocolKind};
use biometric_gateway::core::event_contract::{
    validate_event, AdapterDescriptor, NormalizationContext, RawObservation,
};
use biometric_gateway::core::protocol_negotiation::{
    negotiate_capabilities, negotiate_with_adapter,
};
use biometric_gateway::gateway::{Gateway, SimulatedControllerBridge};
use biometric_gateway::health::HealthStatus;
use biometric_gateway::isolation::IsolatedSimulatedSdk;
use biometric_gateway::lifecycle::{AdapterLifecycle, AdapterLifecycleState};
use biometric_gateway::model::{BiometricEvent, CommandAck, Heartbeat, PendingCommand};
use biometric_gateway::onboarding::OnboardingError;
use biometric_gateway::protocol::connection::ConnectionManager;
use biometric_gateway::protocol::{
    sign_webhook, ConnectionState, HttpRestDecoder, InboundWireFrame, MqttDecoder, OnvifDecoder,
    OsdpDecoder, ProtocolConnection, ProtocolDecoder, ProtocolError, SimulatedConnection,
    TcpDecoder, UsbSerialDecoder, VendorSdkDecoder, WebhookDecoder,
};
use biometric_gateway::queue::{DeliveryOutcome, DurableQueue};
use biometric_gateway::replay::ReplayError;
use biometric_gateway::transport::{BackendTransport, TransportError};
use biometric_gateway::ubda::{RuntimeError, UbdaRuntime};
use chrono::{Duration, Utc};
use serde_json::json;
use uuid::Uuid;

fn policy() -> CapabilityPolicy {
    CapabilityPolicy {
        allowed_protocols: ProtocolKind::ALL.to_vec(),
        allowed_capabilities: vec![
            DeviceCapability::FaceVerification,
            DeviceCapability::FingerprintVerification,
            DeviceCapability::ConfidenceScore,
            DeviceCapability::DirectionDetection,
            DeviceCapability::EventSequence,
            DeviceCapability::OfflineBuffering,
            DeviceCapability::Heartbeat,
            DeviceCapability::TamperReporting,
            DeviceCapability::DoorState,
            DeviceCapability::OsdpSecureChannel,
            DeviceCapability::OnvifDiscovery,
        ],
        required_capabilities: vec![],
        max_payload_bytes: 64 * 1024,
        allow_remote_unlock: false,
        allow_network_discovery: false,
    }
}

fn acme_descriptor() -> DeviceDescriptor {
    DeviceDescriptor {
        device_code: "SIM-ACME-1".into(),
        vendor: "SIM-ACME".into(),
        model: "SIM-FACE-REST".into(),
        firmware_version: Some("0.1.0-sim".into()),
        protocol: ProtocolKind::HttpRest,
        endpoint_ref: Some("endpoint:acme-face-1".into()),
        modalities: vec![DeviceModality::Face],
        capabilities: vec![
            "FACE_VERIFICATION".into(),
            "CONFIDENCE_SCORE".into(),
            "DIRECTION_DETECTION".into(),
            "EVENT_SEQUENCE".into(),
            "OFFLINE_BUFFERING".into(),
            "HEARTBEAT".into(),
        ],
    }
}

fn zyra_descriptor() -> DeviceDescriptor {
    DeviceDescriptor {
        device_code: "SIM-ZYRA-1".into(),
        vendor: "SIM-ZYRA".into(),
        model: "SIM-FP-MQTT".into(),
        firmware_version: Some("0.1.0-sim".into()),
        protocol: ProtocolKind::Mqtt,
        endpoint_ref: Some("endpoint:zyra-fp-1".into()),
        modalities: vec![DeviceModality::Fingerprint],
        capabilities: vec![
            "FINGERPRINT_VERIFICATION".into(),
            "CONFIDENCE_SCORE".into(),
            "DIRECTION_DETECTION".into(),
            "EVENT_SEQUENCE".into(),
            "OFFLINE_BUFFERING".into(),
            "HEARTBEAT".into(),
        ],
    }
}

fn runtime_with_vendors() -> UbdaRuntime {
    let mut registry = AdapterRegistry::new();
    register_simulated_vendors(&mut registry).unwrap();
    UbdaRuntime::new(registry, policy()).unwrap()
}

fn acme_observation(event_id: &str, matched: bool) -> RawObservation {
    RawObservation::from_json(&SimulatedAcmeFaceAdapter::sample_payload(
        event_id, "EMP-1001", matched,
    ))
}

fn zyra_observation(msg_id: &str, passed: bool) -> RawObservation {
    RawObservation::from_json(&SimulatedZyraFingerAdapter::sample_payload(
        msg_id, "FP-2002", passed,
    ))
}

#[test]
fn two_simulated_vendors_normalize_different_payloads_to_one_contract() {
    let mut registry = AdapterRegistry::new();
    register_simulated_vendors(&mut registry).unwrap();
    assert_eq!(registry.len(), 2);
    assert_eq!(registry.list_descriptors().len(), 2);
    assert!(registry.resolve("sim-acme", ProtocolKind::HttpRest).is_ok());
    assert!(registry.resolve("SIM-ZYRA", ProtocolKind::Mqtt).is_ok());
    assert!(registry
        .resolve("SIM-ZYRA", ProtocolKind::HttpRest)
        .is_err());

    let mut runtime = runtime_with_vendors();
    let acme = runtime.onboard(acme_descriptor(), "GATE-1").unwrap();
    let zyra = runtime.onboard(zyra_descriptor(), "GATE-2").unwrap();
    assert!(acme.negotiation.compatible);
    assert!(zyra.negotiation.compatible);
    assert_eq!(acme.context.gate_code, "GATE-1");
    assert_eq!(zyra.context.gate_code, "GATE-2");

    let acme_events = runtime
        .ingest_observation("SIM-ACME-1", &acme_observation("acme-evt-0001", true))
        .unwrap();
    assert_eq!(acme_events.len(), 1);
    let acme_event = &acme_events[0];
    validate_event(acme_event, &acme.context).unwrap();
    assert_eq!(acme_event.event_type, "VERIFICATION");
    assert_eq!(acme_event.verification_result.as_deref(), Some("MATCH"));
    assert_eq!(acme_event.credential_type.as_deref(), Some("FACE"));
    assert_eq!(acme_event.direction.as_deref(), Some("IN"));
    assert_eq!(acme_event.confidence, Some(0.97));
    assert_eq!(
        acme_event.gate_code, "GATE-1",
        "untrusted payload gate ignored"
    );
    assert_eq!(
        acme_event.captured_at.to_rfc3339(),
        "2026-01-01T00:00:00+00:00"
    );
    let acme_ref = acme_event.credential_reference.as_deref().unwrap();
    assert!(acme_ref.starts_with("vref:sim.acme-face.rest:"));
    assert!(!acme_ref.contains("EMP-1001"));
    let meta = acme_event.metadata.as_ref().unwrap();
    assert_eq!(meta.get("simulated"), Some(&json!(true)));

    let zyra_events = runtime
        .ingest_observation("SIM-ZYRA-1", &zyra_observation("zyra-msg-0001", true))
        .unwrap();
    assert_eq!(zyra_events.len(), 1);
    let zyra_event = &zyra_events[0];
    validate_event(zyra_event, &zyra.context).unwrap();
    assert_eq!(zyra_event.event_type, "VERIFICATION");
    assert_eq!(zyra_event.verification_result.as_deref(), Some("MATCH"));
    assert_eq!(zyra_event.credential_type.as_deref(), Some("FINGERPRINT"));
    assert_eq!(zyra_event.direction.as_deref(), Some("IN"));
    assert_eq!(zyra_event.confidence, Some(0.885));
    assert_eq!(zyra_event.sequence_number, Some(7));
    assert_eq!(zyra_event.gate_code, "GATE-2");
    assert_eq!(zyra_event.captured_at.timestamp_millis(), 1_767_225_600_000);
    let zyra_ref = zyra_event.credential_reference.as_deref().unwrap();
    assert!(zyra_ref.starts_with("vref:sim.zyra-fp.mqtt:"));
    assert!(!zyra_ref.contains("FP-2002"));
    assert_eq!(
        zyra_event.metadata.as_ref().unwrap().get("simulated"),
        Some(&json!(true))
    );

    // Same vendor message id produces the same canonical id on a fresh runtime.
    let mut runtime_again = runtime_with_vendors();
    runtime_again.onboard(acme_descriptor(), "GATE-1").unwrap();
    let repeated = runtime_again
        .ingest_observation("SIM-ACME-1", &acme_observation("acme-evt-0001", true))
        .unwrap();
    assert_eq!(repeated[0].event_id, acme_event.event_id);
    assert_eq!(
        repeated[0].credential_reference,
        acme_event.credential_reference
    );

    // NO_MATCH carries no credential reference and never leaks raw subject tokens.
    let no_match = runtime
        .ingest_observation("SIM-ZYRA-1", &zyra_observation("zyra-msg-0002", false))
        .unwrap();
    assert_eq!(no_match[0].verification_result.as_deref(), Some("NO_MATCH"));
    assert_eq!(no_match[0].credential_reference, None);
}

#[test]
fn unknown_and_disallowed_capabilities_are_rejected_strictly() {
    let mut bad = acme_descriptor();
    bad.capabilities.push("ARBITRARY_CODE_EXEC".into());
    assert!(bad.validate().is_err());
    let result = negotiate_capabilities(&bad, &policy());
    assert!(result.is_err());

    // Adapter capability enforcement: simulated ACME doesn't support tamper.
    let mut unsupported = acme_descriptor();
    unsupported.capabilities.push("TAMPER_REPORTING".into());
    let mut registry = AdapterRegistry::new();
    register_simulated_vendors(&mut registry).unwrap();
    let err =
        biometric_gateway::onboarding::onboard_device(&registry, &policy(), unsupported, "GATE-1")
            .unwrap_err();
    assert!(matches!(err, OnboardingError::Registry(_)));

    // Policy allowlist enforcement: adapter supports direction detection but
    // the deployment policy does not allow it.
    let mut strict_policy = policy();
    strict_policy.allowed_capabilities = vec![
        DeviceCapability::FaceVerification,
        DeviceCapability::ConfidenceScore,
    ];
    let mut runtime_registry = AdapterRegistry::new();
    register_simulated_vendors(&mut runtime_registry).unwrap();
    let err = biometric_gateway::onboarding::onboard_device(
        &runtime_registry,
        &strict_policy,
        acme_descriptor(),
        "GATE-1",
    )
    .unwrap_err();
    match err {
        OnboardingError::Incompatible(result) => {
            assert!(!result.compatible);
            assert!(!result.policy_violations.is_empty());
        }
        other => panic!("expected incompatible policy, got {other:?}"),
    }

    // Policy invariants: no network discovery, no remote unlock by default.
    let mut scanning = policy();
    scanning.allow_network_discovery = true;
    assert!(scanning.validate().is_err());
    let mut unlock = policy();
    unlock.allow_remote_unlock = true;
    assert!(unlock.validate().is_err());

    // ONVIF adapters cannot advertise biometric verification capability.
    struct FakeOnvif;
    impl AdapterPlugin for FakeOnvif {
        fn descriptor(&self) -> AdapterDescriptor {
            AdapterDescriptor {
                adapter_id: "fake.onvif".into(),
                vendor: "SIM-ONVIF".into(),
                protocol: ProtocolKind::Onvif,
                adapter_version: "0.1.0-sim".into(),
                supported_capabilities: vec![DeviceCapability::FaceVerification],
            }
        }
        fn normalize(
            &self,
            _context: &NormalizationContext,
            _raw: &RawObservation,
        ) -> Result<Vec<BiometricEvent>, biometric_gateway::core::AdapterError> {
            Ok(vec![])
        }
    }
    let mut registry = AdapterRegistry::new();
    assert!(registry.register(Arc::new(FakeOnvif)).is_err());

    let mut onvif_device = acme_descriptor();
    onvif_device.protocol = ProtocolKind::Onvif;
    onvif_device.capabilities = vec!["ONVIF_DISCOVERY".into(), "FACE_VERIFICATION".into()];
    let descriptor = onvif_device.clone();
    let mut check = policy();
    check.required_capabilities = vec![];
    // Construct an ONVIF descriptor manifest that (illegally) claims face.
    let fake_manifest = AdapterDescriptor {
        adapter_id: "fake.onvif".into(),
        vendor: "SIM-ONVIF".into(),
        protocol: ProtocolKind::Onvif,
        adapter_version: "0.1.0-sim".into(),
        supported_capabilities: vec![
            DeviceCapability::OnvifDiscovery,
            DeviceCapability::FaceVerification,
        ],
    };
    let result = negotiate_with_adapter(&descriptor, &fake_manifest, &check).unwrap();
    assert!(!result.compatible);
}

#[test]
fn adapter_conformance_harness_accepts_both_simulated_vendors_and_rejects_bad_input() {
    let acme_plugin = simulated_acme_plugin();
    let acme_context = NormalizationContext {
        device_code: "SIM-ACME-1".into(),
        gate_code: "GATE-1".into(),
        adapter_id: "sim.acme-face.rest".into(),
        max_payload_bytes: 64 * 1024,
    };
    let acme_cases = vec![
        ConformanceCase {
            name: "match".into(),
            raw: acme_observation("acme-c-1", true),
            expect_success: true,
        },
        ConformanceCase {
            name: "no-match".into(),
            raw: acme_observation("acme-c-2", false),
            expect_success: true,
        },
        ConformanceCase {
            name: "raw template rejected".into(),
            raw: RawObservation::from_json(&json!({
                "schema": "sim.acme-face.rest/v1",
                "template": "raw-template-bytes",
                "event": {"id": "x", "kind": "face.match"}
            })),
            expect_success: false,
        },
        ConformanceCase {
            name: "malformed json".into(),
            raw: RawObservation::from_bytes(b"{not-json".to_vec()),
            expect_success: false,
        },
        ConformanceCase {
            name: "wrong schema".into(),
            raw: RawObservation::from_json(&json!({
                "schema": "sim.acme-face.rest/v999",
                "event": {"id": "x", "kind": "face.match"}
            })),
            expect_success: false,
        },
    ];
    let report = run_adapter_conformance(acme_plugin.as_ref(), &acme_context, &acme_cases).unwrap();
    assert_eq!(report.adapter_id, "sim.acme-face.rest");
    assert_eq!(report.cases_passed, acme_cases.len());
    assert!(report.events_validated >= 2);

    let zyra_plugin = simulated_zyra_plugin();
    let zyra_context = NormalizationContext {
        device_code: "SIM-ZYRA-1".into(),
        gate_code: "GATE-2".into(),
        adapter_id: "sim.zyra-fp.mqtt".into(),
        max_payload_bytes: 64 * 1024,
    };
    let zyra_cases = vec![
        ConformanceCase {
            name: "pass".into(),
            raw: zyra_observation("zyra-c-1", true),
            expect_success: true,
        },
        ConformanceCase {
            name: "fail".into(),
            raw: zyra_observation("zyra-c-2", false),
            expect_success: true,
        },
        ConformanceCase {
            name: "raw image rejected".into(),
            raw: RawObservation::from_json(&json!({
                "v": 2,
                "msg_id": "x",
                "event": "fp_verify",
                "image": "data:image/png;base64,AAAA"
            })),
            expect_success: false,
        },
    ];
    let report = run_adapter_conformance(zyra_plugin.as_ref(), &zyra_context, &zyra_cases).unwrap();
    assert_eq!(report.adapter_id, "sim.zyra-fp.mqtt");
    assert_eq!(report.cases_passed, zyra_cases.len());
}

#[test]
fn adapter_lifecycle_and_duplicate_registration() {
    let plugin = simulated_acme_plugin();
    let descriptor = plugin.descriptor();
    let mut lifecycle = AdapterLifecycle::new();
    lifecycle.register(descriptor.clone()).unwrap();
    assert_eq!(
        lifecycle.state(&descriptor.adapter_id),
        Some(AdapterLifecycleState::Initializing)
    );
    lifecycle
        .transition(&descriptor.adapter_id, AdapterLifecycleState::Connecting)
        .unwrap();
    lifecycle
        .transition(&descriptor.adapter_id, AdapterLifecycleState::Online)
        .unwrap();
    assert!(lifecycle.accepts_events(&descriptor.adapter_id));
    // Invalid transition: Online cannot jump to Initializing.
    assert!(lifecycle
        .transition(&descriptor.adapter_id, AdapterLifecycleState::Initializing)
        .is_err());
    lifecycle
        .transition(&descriptor.adapter_id, AdapterLifecycleState::Error)
        .unwrap();
    assert!(!lifecycle.accepts_events(&descriptor.adapter_id));
    // From Error the adapter can re-enter Initializing.
    lifecycle
        .transition(&descriptor.adapter_id, AdapterLifecycleState::Initializing)
        .unwrap();
    assert_eq!(lifecycle.len(), 1);
    assert!(!lifecycle.is_empty());

    let mut registry = AdapterRegistry::new();
    registry.register(plugin.clone()).unwrap();
    assert!(registry.register(plugin).is_err());
}

#[test]
fn protocol_decoders_enforce_auth_framing_and_scope() {
    // HTTP REST
    let http = HttpRestDecoder::new(4096, "/api/biometric/adapters/ingest");
    let sample_payload = serde_json::to_vec(&SimulatedAcmeFaceAdapter::sample_payload(
        "acme-p-1", "EMP-1001", true,
    ))
    .unwrap();
    let mut attrs = BTreeMap::new();
    attrs.insert("method".into(), "POST".into());
    attrs.insert("path".into(), "/api/biometric/adapters/ingest".into());
    attrs.insert("content_type".into(), "application/json".into());
    let unauthenticated = InboundWireFrame::new(
        ProtocolKind::HttpRest,
        sample_payload.clone(),
        attrs.clone(),
    );
    assert!(matches!(
        http.decode(unauthenticated),
        Err(ProtocolError::Unauthenticated(_))
    ));
    attrs.insert("device_authenticated".into(), "true".into());
    let authenticated = InboundWireFrame::new(
        ProtocolKind::HttpRest,
        sample_payload.clone(),
        attrs.clone(),
    );
    assert_eq!(http.decode(authenticated).unwrap().payload, sample_payload);
    let mut bad_path_attrs = attrs.clone();
    bad_path_attrs.insert("path".into(), "/api/other".into());
    assert!(http
        .decode(InboundWireFrame::new(
            ProtocolKind::HttpRest,
            sample_payload.clone(),
            bad_path_attrs
        ))
        .is_err());

    // Signed webhook with tamper/replay/skew checks.
    let secret = "test-webhook-secret";
    let decoder = WebhookDecoder::new(secret, 4096);
    let timestamp = Utc::now().timestamp();
    let nonce = "nonce-12345678";
    let payload = br#"{"ok":true}"#.to_vec();
    let signature = sign_webhook(secret, timestamp, nonce, &payload);
    let mut wh_attrs = BTreeMap::new();
    wh_attrs.insert("timestamp".into(), timestamp.to_string());
    wh_attrs.insert("nonce".into(), nonce.into());
    wh_attrs.insert("signature".into(), signature.clone());
    let frame = InboundWireFrame::new(ProtocolKind::Webhook, payload.clone(), wh_attrs.clone());
    let decoded = decoder.decode(frame).unwrap();
    assert_eq!(decoded.payload, payload);
    let replay = InboundWireFrame::new(ProtocolKind::Webhook, payload.clone(), wh_attrs.clone());
    assert!(matches!(
        decoder.decode(replay),
        Err(ProtocolError::ReplayDetected(_))
    ));
    let mut tampered = wh_attrs.clone();
    tampered.insert("nonce".into(), "nonce-87654321".into());
    let tampered_frame =
        InboundWireFrame::new(ProtocolKind::Webhook, b"{\"ok\":false}".to_vec(), tampered);
    assert!(matches!(
        decoder.decode(tampered_frame),
        Err(ProtocolError::Unauthenticated(_))
    ));
    let mut old_attrs = wh_attrs.clone();
    let old_ts = timestamp - 3600;
    old_attrs.insert("timestamp".into(), old_ts.to_string());
    old_attrs.insert("nonce".into(), "nonce-old-1234".into());
    old_attrs.insert(
        "signature".into(),
        sign_webhook(secret, old_ts, "nonce-old-1234", &payload),
    );
    assert!(matches!(
        decoder.decode(InboundWireFrame::new(
            ProtocolKind::Webhook,
            payload.clone(),
            old_attrs
        )),
        Err(ProtocolError::Unauthenticated(_))
    ));

    // MQTT: topic allowlist, TLS/auth flags, retained rejection.
    let mqtt = MqttDecoder::new(4096, vec!["biometric/{device}/events".into()]);
    let topic = SimulatedZyraFingerAdapter::mqtt_topic("SIM-ZYRA-1");
    let zyra_payload = serde_json::to_vec(&SimulatedZyraFingerAdapter::sample_payload(
        "zyra-p-1", "FP-2002", true,
    ))
    .unwrap();
    let mut mqtt_attrs = BTreeMap::new();
    mqtt_attrs.insert("device_code".into(), "SIM-ZYRA-1".into());
    mqtt_attrs.insert("device_authenticated".into(), "true".into());
    mqtt_attrs.insert("tls".into(), "true".into());
    let mut mqtt_frame =
        InboundWireFrame::new(ProtocolKind::Mqtt, zyra_payload.clone(), mqtt_attrs.clone());
    mqtt_frame.topic = Some(topic.clone());
    assert_eq!(mqtt.decode(mqtt_frame).unwrap().payload, zyra_payload);
    let mut retained_attrs = mqtt_attrs.clone();
    retained_attrs.insert("retained".into(), "true".into());
    let mut retained =
        InboundWireFrame::new(ProtocolKind::Mqtt, zyra_payload.clone(), retained_attrs);
    retained.topic = Some(topic.clone());
    assert!(mqtt.decode(retained).is_err());
    let mut wrong_topic =
        InboundWireFrame::new(ProtocolKind::Mqtt, zyra_payload.clone(), mqtt_attrs.clone());
    wrong_topic.topic = Some("biometric/OTHER/events".into());
    assert!(matches!(
        mqtt.decode(wrong_topic),
        Err(ProtocolError::Unauthenticated(_))
    ));
    let mut no_tls_attrs = mqtt_attrs.clone();
    no_tls_attrs.insert("tls".into(), "false".into());
    let mut no_tls = InboundWireFrame::new(ProtocolKind::Mqtt, zyra_payload.clone(), no_tls_attrs);
    no_tls.topic = Some(topic);
    assert!(matches!(
        mqtt.decode(no_tls),
        Err(ProtocolError::Unauthenticated(_))
    ));

    // TCP strict length prefix.
    let tcp = TcpDecoder::new(4096);
    let body = zyra_payload.clone();
    let mut framed = Vec::new();
    framed.extend_from_slice(&(body.len() as u16).to_be_bytes());
    framed.extend_from_slice(&body);
    let mut tcp_attrs = BTreeMap::new();
    tcp_attrs.insert("device_authenticated".into(), "true".into());
    let decoded = tcp
        .decode(InboundWireFrame::new(
            ProtocolKind::Tcp,
            framed.clone(),
            tcp_attrs.clone(),
        ))
        .unwrap();
    assert_eq!(decoded.payload, body);
    let mut bad_len = framed.clone();
    bad_len[0] = 0xFF;
    assert!(tcp
        .decode(InboundWireFrame::new(ProtocolKind::Tcp, bad_len, tcp_attrs))
        .is_err());

    // USB/serial local driver boundary.
    let usb = UsbSerialDecoder::new(4096);
    let mut serial_attrs = BTreeMap::new();
    serial_attrs.insert("driver_authorized".into(), "true".into());
    let mut serial_frame = InboundWireFrame::new(
        ProtocolKind::UsbSerial,
        b"BIOMETRIC:{\"x\":1}\r\n".to_vec(),
        serial_attrs.clone(),
    );
    assert_eq!(
        usb.decode(serial_frame.clone()).unwrap().payload,
        b"{\"x\":1}"
    );
    serial_attrs.insert("driver_authorized".into(), "false".into());
    serial_frame.attributes = serial_attrs;
    assert!(matches!(
        usb.decode(serial_frame),
        Err(ProtocolError::Unauthenticated(_))
    ));

    // OSDP secure channel.
    let osdp = OsdpDecoder::new(4096);
    let mut osdp_attrs = BTreeMap::new();
    osdp_attrs.insert("secure_channel".into(), "true".into());
    osdp_attrs.insert("device_authenticated".into(), "true".into());
    let decoded = osdp
        .decode(InboundWireFrame::new(
            ProtocolKind::Osdp,
            b"OSDP1:{\"x\":1}".to_vec(),
            osdp_attrs.clone(),
        ))
        .unwrap();
    assert_eq!(decoded.payload, b"{\"x\":1}");
    let mut insecure = osdp_attrs;
    insecure.remove("secure_channel");
    assert!(matches!(
        osdp.decode(InboundWireFrame::new(
            ProtocolKind::Osdp,
            b"OSDP1:{\"x\":1}".to_vec(),
            insecure
        )),
        Err(ProtocolError::Unauthenticated(_))
    ));

    // Isolated vendor SDK boundary: allowlisted op only, bounded bytes.
    let sdk = Arc::new(IsolatedSimulatedSdk::new("sim-vendor-sdk"));
    let sdk_decoder = VendorSdkDecoder::new(4096, sdk.clone());
    let mut sdk_attrs = BTreeMap::new();
    sdk_attrs.insert("device_authenticated".into(), "true".into());
    let raw = sdk_decoder
        .decode(InboundWireFrame::new(
            ProtocolKind::VendorSdk,
            b"{\"vendor\":\"sdk\"}".to_vec(),
            sdk_attrs.clone(),
        ))
        .unwrap();
    assert_eq!(raw.source.as_deref(), Some("vendor-sdk:sim-vendor-sdk"));
    let tiny_decoder = VendorSdkDecoder::new(4, sdk);
    assert!(matches!(
        tiny_decoder.decode(InboundWireFrame::new(
            ProtocolKind::VendorSdk,
            b"{\"vendor\":\"sdk\"}".to_vec(),
            sdk_attrs
        )),
        Err(ProtocolError::PayloadTooLarge(4))
    ));

    // ONVIF is discovery-only and rejects biometric verification fields.
    let onvif = OnvifDecoder::new(4096);
    let mut onvif_attrs = BTreeMap::new();
    onvif_attrs.insert("message_type".into(), "camera_discovery".into());
    let discovery = onvif
        .decode(InboundWireFrame::new(
            ProtocolKind::Onvif,
            br#"{"kind":"camera_discovery","camera":"cam-1"}"#.to_vec(),
            onvif_attrs.clone(),
        ))
        .unwrap();
    assert_eq!(
        discovery.attributes.get("onvif_scope").map(String::as_str),
        Some("discovery_only")
    );
    assert!(matches!(
        onvif.decode(InboundWireFrame::new(
            ProtocolKind::Onvif,
            br#"{"kind":"camera_discovery","event_type":"VERIFICATION"}"#.to_vec(),
            onvif_attrs.clone()
        )),
        Err(ProtocolError::Unsupported(_))
    ));
    let mut wrong_type = onvif_attrs;
    wrong_type.insert("message_type".into(), "event".into());
    assert!(onvif
        .decode(InboundWireFrame::new(
            ProtocolKind::Onvif,
            br#"{"kind":"camera_discovery"}"#.to_vec(),
            wrong_type
        ))
        .is_err());
}

#[test]
fn protocol_connection_interruption_replays_buffered_frames_in_order() {
    let mut connection = SimulatedConnection::new(ProtocolKind::Mqtt);
    assert_eq!(connection.state(), ConnectionState::Connected);
    connection.disconnect();
    assert_eq!(connection.state(), ConnectionState::Disconnected);
    assert!(matches!(
        connection.receive(),
        Err(ProtocolError::Disconnected)
    ));

    let frame_a = InboundWireFrame::new(ProtocolKind::Mqtt, b"{\"n\":1}".to_vec(), BTreeMap::new());
    let frame_b = InboundWireFrame::new(ProtocolKind::Mqtt, b"{\"n\":2}".to_vec(), BTreeMap::new());
    connection.push_frame(frame_a);
    connection.push_frame(frame_b);
    assert_eq!(connection.queued_frames(), 2);
    connection.reconnect();
    assert_eq!(connection.state(), ConnectionState::Connected);
    assert_eq!(connection.receive().unwrap().unwrap().payload, b"{\"n\":1}");
    assert_eq!(connection.receive().unwrap().unwrap().payload, b"{\"n\":2}");
    assert!(connection.receive().unwrap().is_none());

    let mut manager = ConnectionManager::new();
    manager
        .register_explicit(
            "dev-1",
            Box::new(SimulatedConnection::new(ProtocolKind::Tcp)),
        )
        .unwrap();
    assert_eq!(manager.len(), 1);
    assert_eq!(
        manager.connection_state("dev-1"),
        Some(ConnectionState::Connected)
    );
    assert!(manager.receive_for("dev-1").unwrap().is_none());
    assert!(manager
        .register_explicit(
            "dev-1",
            Box::new(SimulatedConnection::new(ProtocolKind::Tcp))
        )
        .is_err());
}

#[test]
fn runtime_routes_frames_through_protocol_decoders_and_tracks_health() {
    let mut runtime = runtime_with_vendors();
    runtime.onboard(acme_descriptor(), "GATE-1").unwrap();
    runtime.onboard(zyra_descriptor(), "GATE-2").unwrap();

    let http = HttpRestDecoder::new(64 * 1024, "/api/biometric/adapters/ingest");
    let payload = serde_json::to_vec(&SimulatedAcmeFaceAdapter::sample_payload(
        "acme-frame-1",
        "EMP-1001",
        true,
    ))
    .unwrap();
    let mut http_attrs = BTreeMap::new();
    http_attrs.insert("method".into(), "POST".into());
    http_attrs.insert("path".into(), "/api/biometric/adapters/ingest".into());
    http_attrs.insert("content_type".into(), "application/json".into());
    http_attrs.insert("device_authenticated".into(), "true".into());
    let events = runtime
        .ingest_frame(
            "SIM-ACME-1",
            InboundWireFrame::new(ProtocolKind::HttpRest, payload, http_attrs),
            &http,
        )
        .unwrap();
    assert_eq!(events.len(), 1);
    assert_eq!(
        runtime.health_snapshot("SIM-ACME-1").status,
        HealthStatus::Online
    );

    let mqtt = MqttDecoder::new(64 * 1024, vec!["biometric/{device}/events".into()]);
    let topic = SimulatedZyraFingerAdapter::mqtt_topic("SIM-ZYRA-1");
    let payload = serde_json::to_vec(&SimulatedZyraFingerAdapter::sample_payload(
        "zyra-frame-1",
        "FP-2002",
        false,
    ))
    .unwrap();
    let mut mqtt_attrs = BTreeMap::new();
    mqtt_attrs.insert("device_code".into(), "SIM-ZYRA-1".into());
    mqtt_attrs.insert("device_authenticated".into(), "true".into());
    mqtt_attrs.insert("tls".into(), "true".into());
    let mut frame = InboundWireFrame::new(ProtocolKind::Mqtt, payload, mqtt_attrs);
    frame.topic = Some(topic);
    let events = runtime.ingest_frame("SIM-ZYRA-1", frame, &mqtt).unwrap();
    assert_eq!(events[0].verification_result.as_deref(), Some("NO_MATCH"));
    assert_eq!(
        runtime.health_snapshot("SIM-ZYRA-1").status,
        HealthStatus::Online
    );

    // A transport failure degrades only that device.
    runtime.record_transport_failure("SIM-ACME-1", "webhook timeout");
    let acme_health = runtime.health_snapshot("SIM-ACME-1");
    assert_eq!(acme_health.status, HealthStatus::Degraded);
    assert_eq!(acme_health.transport_failures, 1);
    assert_eq!(
        runtime.health_snapshot("SIM-ZYRA-1").status,
        HealthStatus::Online
    );
    runtime.record_transport_success("SIM-ACME-1");
    assert_eq!(
        runtime.health_snapshot("SIM-ACME-1").status,
        HealthStatus::Online
    );
}

#[test]
fn adapter_failure_is_isolated_and_recovers() {
    let mut runtime = runtime_with_vendors();
    runtime.onboard(acme_descriptor(), "GATE-1").unwrap();
    runtime.onboard(zyra_descriptor(), "GATE-2").unwrap();

    let malformed = RawObservation::from_bytes(b"{bad-json".to_vec());
    for _ in 0..3 {
        let err = runtime
            .ingest_observation("SIM-ACME-1", &malformed)
            .unwrap_err();
        assert!(matches!(err, RuntimeError::Adapter(_)));
    }
    let failed = runtime.health_snapshot("SIM-ACME-1");
    assert_eq!(failed.status, HealthStatus::Offline);
    assert_eq!(failed.adapter_failures, 3);
    assert!(failed.last_error.is_some());

    // The other vendor keeps working.
    let zyra_events = runtime
        .ingest_observation("SIM-ZYRA-1", &zyra_observation("zyra-health-1", true))
        .unwrap();
    assert_eq!(zyra_events.len(), 1);
    assert_eq!(
        runtime.health_snapshot("SIM-ZYRA-1").status,
        HealthStatus::Online
    );

    // Recovery clears consecutive failures and returns ONLINE.
    let recovered = runtime
        .ingest_observation("SIM-ACME-1", &acme_observation("acme-health-1", true))
        .unwrap();
    assert_eq!(recovered.len(), 1);
    let health = runtime.health_snapshot("SIM-ACME-1");
    assert_eq!(health.status, HealthStatus::Online);
    assert_eq!(health.consecutive_failures, 0);
    assert_eq!(
        health.adapter_failures, 3,
        "lifetime failure counter retained"
    );

    // Queued events mark a device degraded without losing it.
    runtime.set_queue_depth("SIM-ZYRA-1", 2);
    assert_eq!(
        runtime.health_snapshot("SIM-ZYRA-1").status,
        HealthStatus::Degraded
    );
}

#[tokio::test]
async fn duplicate_replay_and_offline_queue_recovery_for_ubda_events() {
    let mut runtime = runtime_with_vendors();
    runtime.onboard(acme_descriptor(), "GATE-1").unwrap();
    runtime.onboard(zyra_descriptor(), "GATE-2").unwrap();

    let first = runtime
        .ingest_observation("SIM-ACME-1", &acme_observation("acme-dup-1", true))
        .unwrap();
    let replay = runtime
        .ingest_observation("SIM-ACME-1", &acme_observation("acme-dup-1", true))
        .unwrap_err();
    assert!(matches!(
        replay,
        RuntimeError::Replay(ReplayError::ReplayDetected)
    ));

    let second = runtime
        .ingest_observation("SIM-ZYRA-1", &zyra_observation("zyra-dup-1", true))
        .unwrap();

    let mut path = std::env::temp_dir();
    path.push(format!("ubda-queue-test-{}.json", Uuid::new_v4()));
    let mut queue = DurableQueue::open(&path).unwrap();
    assert!(queue.enqueue(first[0].clone()).unwrap());
    assert!(!queue.enqueue(first[0].clone()).unwrap());
    assert!(queue.enqueue(second[0].clone()).unwrap());
    assert_eq!(queue.len(), 2);

    // Backend outage: head stays queued, attempts increment, order preserved.
    let offline = queue
        .flush(10, |_event| async { Err("backend offline".to_string()) })
        .await;
    assert!(offline.is_err());
    assert_eq!(queue.len(), 2);
    assert_eq!(queue.items()[0].attempts, 1);

    // Process restart: durable queue reloads both events.
    drop(queue);
    let mut queue = DurableQueue::open(&path).unwrap();
    assert_eq!(queue.len(), 2);
    let delivered = Arc::new(Mutex::new(Vec::<String>::new()));
    let delivered_for_flush = Arc::clone(&delivered);
    let (count, rejected) = queue
        .flush(10, move |event| {
            let delivered = Arc::clone(&delivered_for_flush);
            let event = event.clone();
            async move {
                delivered.lock().unwrap().push(event.event_id.clone());
                Ok(DeliveryOutcome::Accepted)
            }
        })
        .await
        .unwrap();
    assert_eq!(count, 2);
    assert!(rejected.is_empty());
    assert!(queue.is_empty());
    assert_eq!(
        *delivered.lock().unwrap(),
        vec![first[0].event_id.clone(), second[0].event_id.clone()]
    );
    std::fs::remove_file(&path).ok();
}

#[derive(Default)]
struct RecordingTransport {
    received: Mutex<Vec<BiometricEvent>>,
}

#[async_trait]
impl BackendTransport for RecordingTransport {
    async fn send_event(&self, event: &BiometricEvent) -> Result<DeliveryOutcome, TransportError> {
        self.received.lock().unwrap().push(event.clone());
        Ok(DeliveryOutcome::Accepted)
    }
    async fn send_heartbeat(&self, _heartbeat: &Heartbeat) -> Result<(), TransportError> {
        Ok(())
    }
    async fn poll_commands(&self) -> Result<Vec<PendingCommand>, TransportError> {
        Ok(vec![])
    }
    async fn ack_command(&self, _ack: &CommandAck) -> Result<(), TransportError> {
        Ok(())
    }
}

#[tokio::test]
async fn ubda_adapter_bridges_into_existing_gateway_queue_and_transport() {
    let mut runtime = runtime_with_vendors();
    runtime.onboard(acme_descriptor(), "GATE-1").unwrap();
    let mut adapter = runtime.adapter_for("SIM-ACME-1").unwrap();
    assert_eq!(adapter.name(), "sim.acme-face.rest");
    assert_eq!(
        adapter
            .ingest_observation(&acme_observation("acme-gw-1", true))
            .unwrap(),
        1
    );
    assert_eq!(adapter.pending_len(), 1);
    let mut path = std::env::temp_dir();
    path.push(format!("ubda-gateway-test-{}.json", Uuid::new_v4()));
    let transport = Arc::new(RecordingTransport::default());
    let mut gateway = Gateway::new(
        "SIM-ACME-1",
        Box::new(adapter),
        DurableQueue::open(&path).unwrap(),
        transport.clone(),
        Arc::new(SimulatedControllerBridge),
    );
    assert_eq!(gateway.collect_adapter_events().unwrap(), 1);
    assert_eq!(gateway.queue.len(), 1);
    assert_eq!(gateway.flush_queue(10).await.unwrap(), 1);
    assert_eq!(transport.received.lock().unwrap().len(), 1);
    assert_eq!(
        transport.received.lock().unwrap()[0]
            .credential_type
            .as_deref(),
        Some("FACE")
    );
    assert_eq!(gateway.health_snapshot().status, "ONLINE");
    std::fs::remove_file(&path).ok();
}

#[test]
fn replay_guard_expires_keys_after_ttl() {
    let mut guard = biometric_gateway::replay::ReplayGuard::new(60, 2);
    let now = Utc::now();
    guard.check_and_record("a", now).unwrap();
    assert_eq!(
        guard.check_and_record("a", now + Duration::seconds(1)),
        Err(ReplayError::ReplayDetected)
    );
    // After TTL the key is pruned and may be accepted again.
    guard
        .check_and_record("a", now + Duration::seconds(61))
        .unwrap();
    guard
        .check_and_record("b", now + Duration::seconds(61))
        .unwrap();
    assert_eq!(
        guard.check_and_record("c", now + Duration::seconds(61)),
        Err(ReplayError::CapacityExceeded)
    );
}

#[test]
fn third_simulated_adapter_integrates_without_core_changes() {
    let plugin = biometric_gateway::adapters::simulated_pollara_plugin();
    let context = NormalizationContext {
        device_code: "SIM-POLLARA-1".into(),
        gate_code: "GATE-3".into(),
        adapter_id: "sim.pollara-card.tcp".into(),
        max_payload_bytes: 64 * 1024,
    };
    let descriptor = plugin.descriptor();
    assert_eq!(descriptor.protocol, ProtocolKind::Tcp);
    assert!(descriptor.supported_capabilities.iter().any(|c| matches!(
        c,
        DeviceCapability::MultiFactorVerification | DeviceCapability::LivenessResult
    )));

    let raw = RawObservation::from_json(&SimulatedPollaraAdapter::sample_payload(
        "pollara-evt-0001",
        "MF-3003",
        true,
    ));
    let events = plugin.normalize(&context, &raw).unwrap();
    assert_eq!(events.len(), 1);
    let event = &events[0];
    validate_event(event, &context).unwrap();
    assert_eq!(event.event_type, "VERIFICATION");
    assert_eq!(event.verification_result.as_deref(), Some("MATCH"));
    assert_eq!(event.credential_type.as_deref(), Some("MULTI_FACTOR"));
    assert_eq!(event.direction.as_deref(), Some("OUT"));
    assert_eq!(event.confidence, Some(0.92));
    assert_eq!(event.sequence_number, Some(42));
    let ref_text = event.credential_reference.as_deref().unwrap();
    assert!(ref_text.starts_with("vref:sim.pollara-card.tcp:"));
    assert!(!ref_text.contains("MF-3003"));

    // LIVENESS_FAILED maps cleanly and carries metadata; no credential ref.
    let raw_fail = RawObservation::from_json(&SimulatedPollaraAdapter::sample_payload(
        "pollara-evt-0002",
        "MF-3003",
        false,
    ));
    let events_fail = plugin.normalize(&context, &raw_fail).unwrap();
    validate_event(&events_fail[0], &context).unwrap();
    assert_eq!(
        events_fail[0].verification_result.as_deref(),
        Some("LIVENESS_FAILED")
    );
    assert_eq!(events_fail[0].credential_reference, None);
    assert_eq!(
        events_fail[0]
            .metadata
            .as_ref()
            .unwrap()
            .get("liveness_result"),
        Some(&json!("FAILED"))
    );

    // Wrong schema version is rejected without panicking.
    let mut bad = SimulatedPollaraAdapter::sample_payload("pollara-evt-0003", "MF-3003", true);
    bad.as_object_mut().unwrap()["v"] = serde_json::json!(99);
    let raw_bad = RawObservation::from_json(&bad);
    assert!(plugin.normalize(&context, &raw_bad).is_err());
}

#[test]
fn capability_and_lifecycle_state_machines_distinguish_supported_from_verified() {
    use biometric_gateway::core::capability_contract::CapabilityStatus;
    use biometric_gateway::lifecycle::AdapterLifecycleState;

    assert_eq!(
        CapabilityStatus::SimulatorTested.as_str(),
        "SIMULATOR_TESTED"
    );
    assert_eq!(CapabilityStatus::HardwareTested.as_str(), "HARDWARE_TESTED");
    // `Unverified` is a distinct, first-class status.
    assert_ne!(
        CapabilityStatus::Unverified,
        CapabilityStatus::SimulatorTested
    );

    // Lifecycle state machine: register -> init -> connecting -> online ->
    // degraded -> offline -> error.
    let plugin = simulated_acme_plugin();
    let descriptor = plugin.descriptor();
    let mut lifecycle = biometric_gateway::lifecycle::AdapterLifecycle::new();
    lifecycle.register(descriptor).unwrap();
    assert_eq!(
        lifecycle.state("sim.acme-face.rest"),
        Some(AdapterLifecycleState::Initializing)
    );
    lifecycle
        .transition("sim.acme-face.rest", AdapterLifecycleState::Connecting)
        .unwrap();
    lifecycle
        .transition("sim.acme-face.rest", AdapterLifecycleState::Online)
        .unwrap();
    assert!(lifecycle.accepts_events("sim.acme-face.rest"));
    lifecycle
        .transition("sim.acme-face.rest", AdapterLifecycleState::Degraded)
        .unwrap();
    assert!(lifecycle.accepts_events("sim.acme-face.rest"));
    lifecycle
        .transition("sim.acme-face.rest", AdapterLifecycleState::Offline)
        .unwrap();
    assert!(!lifecycle.accepts_events("sim.acme-face.rest"));
    // Invalid transition: offline cannot jump straight to online.
    assert!(lifecycle
        .transition("sim.acme-face.rest", AdapterLifecycleState::Online)
        .is_err());
}

#[test]
fn compatibility_report_never_claims_universal_compatibility() {
    use biometric_gateway::core::compatibility::{
        matches_firmware_range, report_from_negotiation, DeviceCompatibilityStatus, PartialStatus,
    };
    let unmet = vec![
        DeviceCapability::TamperReporting,
        DeviceCapability::AccessDecisionCallback,
    ];
    let not_compatible = report_from_negotiation(
        false,
        &unmet,
        ProtocolKind::Mqtt,
        &[biometric_gateway::core::DeviceModality::Fingerprint],
        Some("2.4.1"),
        &["<=2.3".to_string()],
        false,
    );
    assert_eq!(
        not_compatible.status,
        DeviceCompatibilityStatus::NotAssessed
    );
    assert_eq!(
        not_compatible.partial,
        Some(PartialStatus::PartiallyCompatible)
    );
    assert!(!matches_firmware_range("2.4.1", "2.3"));
    assert!(matches_firmware_range("2.2", "<=2.3"));
    not_compatible.assert_no_universal_claim().unwrap();

    let unverified_firmware = report_from_negotiation(
        false,
        &unmet,
        ProtocolKind::Mqtt,
        &[biometric_gateway::core::DeviceModality::Fingerprint],
        Some("9.9"),
        &["<=2.3".to_string()],
        false,
    );
    assert!(unverified_firmware.unverified_firmware);

    let compatible = report_from_negotiation(
        true,
        &[],
        ProtocolKind::Mqtt,
        &[biometric_gateway::core::DeviceModality::Fingerprint],
        Some("2.2"),
        &["<=2.3".to_string()],
        true,
    );
    assert_eq!(
        compatible.status,
        DeviceCompatibilityStatus::SimulatorTested
    );
    assert_eq!(compatible.partial, None);
    compatible.assert_no_universal_claim().unwrap();

    // No enum variant may ever read "UNIVERSALLY_COMPATIBLE".
    let statuses = [
        DeviceCompatibilityStatus::NotAssessed,
        DeviceCompatibilityStatus::DocumentationVerified,
        DeviceCompatibilityStatus::SimulatorTested,
        DeviceCompatibilityStatus::HardwareTested,
        DeviceCompatibilityStatus::Accepted,
    ];
    for status in statuses {
        assert_ne!(status.as_str(), "UNIVERSALLY_COMPATIBLE");
    }
}

#[test]
fn new_event_types_and_modalities_pass_contract_validation() {
    let context = NormalizationContext {
        device_code: "DEV-1".into(),
        gate_code: "GATE-1".into(),
        adapter_id: "adapter-1".into(),
        max_payload_bytes: 4096,
    };
    // ACCESS_REQUEST and GATE_FEEDBACK are allowed event types.
    let access_request = BiometricEvent {
        event_id: "ubda-access-request".into(),
        vendor_event_reference: "r1".into(),
        gate_code: "GATE-1".into(),
        event_type: "ACCESS_REQUEST".into(),
        verification_result: None,
        credential_type: Some("CARD".into()),
        credential_reference: Some("vref:adapter-1:0123456789abcdef".into()),
        confidence: None,
        direction: Some("IN".into()),
        sequence_number: Some(1),
        captured_at: Utc::now(),
        metadata: None,
    };
    validate_event(&access_request, &context).unwrap();

    let gate_feedback = BiometricEvent {
        event_id: "ubda-gate-feedback".into(),
        vendor_event_reference: "g1".into(),
        gate_code: "GATE-1".into(),
        event_type: "GATE_FEEDBACK".into(),
        verification_result: None,
        credential_type: None,
        credential_reference: None,
        confidence: None,
        direction: None,
        sequence_number: None,
        captured_at: Utc::now(),
        metadata: None,
    };
    validate_event(&gate_feedback, &context).unwrap();

    // LIVENESS_FAILED with a liveness-capable credential type is valid.
    let liveness = BiometricEvent {
        event_id: "ubda-liveness-fail".into(),
        vendor_event_reference: "l1".into(),
        gate_code: "GATE-1".into(),
        event_type: "VERIFICATION".into(),
        verification_result: Some("LIVENESS_FAILED".into()),
        credential_type: Some("MULTI_FACTOR".into()),
        credential_reference: None,
        confidence: Some(0.05),
        direction: Some("UNKNOWN".into()),
        sequence_number: None,
        captured_at: Utc::now(),
        metadata: None,
    };
    validate_event(&liveness, &context).unwrap();

    // LIVENESS_FAILED with a non-liveness credential type is rejected.
    let bad_liveness = BiometricEvent {
        credential_type: Some("CARD".into()),
        ..liveness.clone()
    };
    assert!(validate_event(&bad_liveness, &context).is_err());
}
