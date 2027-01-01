use chrono::{TimeZone, Utc};
use serde_json::{Map, Value};

use crate::core::adapter_registry::AdapterError;
use crate::core::adapter_registry::AdapterPlugin;
use crate::core::capability_contract::DeviceCapability;
use crate::core::device_contract::ProtocolKind;
use crate::core::event_contract::{
    canonical_event_id, metadata_map, opaque_identity_reference, parse_json_payload,
    AdapterDescriptor, NormalizationContext, RawObservation,
};
use crate::model::BiometricEvent;

const ADAPTER_ID: &str = "sim.zyra-fp.mqtt";
const VENDOR: &str = "SIM-ZYRA";
const SCHEMA_VERSION: i64 = 2;

/// SIMULATED manufacturer #2: MQTT fingerprint terminal with a flat payload,
/// epoch-millisecond timestamps, integer percentage scores and short keys.
/// Deliberately different from the ACME REST format to prove normalization is
/// adapter-owned and the CEJOS event contract is vendor-independent.
#[derive(Debug, Default, Clone)]
pub struct SimulatedZyraFingerAdapter;

impl SimulatedZyraFingerAdapter {
    pub fn new() -> Self {
        Self
    }

    pub fn sample_payload(msg_id: &str, subject_token: &str, passed: bool) -> Value {
        let mut root = Map::new();
        root.insert("v".into(), Value::from(SCHEMA_VERSION));
        root.insert("msg_id".into(), Value::String(msg_id.into()));
        root.insert("ts_ms".into(), Value::from(1_767_225_600_000i64));
        root.insert("event".into(), Value::String("fp_verify".into()));
        root.insert(
            "outcome".into(),
            Value::String(if passed { "pass" } else { "fail" }.into()),
        );
        root.insert(
            "score".into(),
            Value::from(if passed { 88.5 } else { 31.0 }),
        );
        if passed {
            let mut badge = Map::new();
            badge.insert("uid".into(), Value::String(subject_token.into()));
            root.insert("badge".into(), Value::Object(badge));
        }
        root.insert("door".into(), Value::String("entry".into()));
        root.insert("seq".into(), Value::from(7));
        Value::Object(root)
    }

    pub fn mqtt_topic(device_code: &str) -> String {
        format!("biometric/{device_code}/events")
    }
}

impl AdapterPlugin for SimulatedZyraFingerAdapter {
    fn descriptor(&self) -> AdapterDescriptor {
        AdapterDescriptor {
            adapter_id: ADAPTER_ID.into(),
            vendor: VENDOR.into(),
            protocol: ProtocolKind::Mqtt,
            adapter_version: "0.1.0-sim".into(),
            supported_capabilities: vec![
                DeviceCapability::FingerprintVerification,
                DeviceCapability::ConfidenceScore,
                DeviceCapability::DirectionDetection,
                DeviceCapability::EventSequence,
                DeviceCapability::OfflineBuffering,
                DeviceCapability::Heartbeat,
            ],
        }
    }

    fn normalize(
        &self,
        context: &NormalizationContext,
        raw: &RawObservation,
    ) -> Result<Vec<BiometricEvent>, AdapterError> {
        if context.adapter_id != ADAPTER_ID {
            return Err(AdapterError::ContractViolation(
                "normalization context adapter_id does not match ZYRA adapter".into(),
            ));
        }
        let root = parse_json_payload(raw, context)?;
        let version = root
            .get("v")
            .and_then(Value::as_i64)
            .ok_or_else(|| AdapterError::MalformedPayload("v is required".into()))?;
        if version != SCHEMA_VERSION {
            return Err(AdapterError::UnsupportedPayload(format!(
                "unsupported ZYRA payload version: {version}"
            )));
        }
        let vendor_id = root
            .get("msg_id")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty() && value.len() <= 120)
            .ok_or_else(|| AdapterError::MalformedPayload("msg_id is required".into()))?
            .to_string();
        let kind = root
            .get("event")
            .and_then(Value::as_str)
            .ok_or_else(|| AdapterError::MalformedPayload("event is required".into()))?;
        if kind != "fp_verify" {
            return Err(AdapterError::UnsupportedPayload(format!(
                "unsupported ZYRA event: {kind}"
            )));
        }
        let result = match root.get("outcome").and_then(Value::as_str) {
            Some("pass") => "MATCH",
            Some("fail") => "NO_MATCH",
            Some("err") => "ERROR",
            other => {
                return Err(AdapterError::UnsupportedPayload(format!(
                    "unsupported ZYRA outcome: {other:?}"
                )))
            }
        };
        let ts_ms = root
            .get("ts_ms")
            .and_then(Value::as_i64)
            .ok_or_else(|| AdapterError::MalformedPayload("ts_ms is required".into()))?;
        let captured_at = Utc
            .timestamp_millis_opt(ts_ms)
            .single()
            .ok_or_else(|| AdapterError::MalformedPayload("ts_ms is out of range".into()))?;
        let score_percent = root
            .get("score")
            .and_then(Value::as_f64)
            .ok_or_else(|| AdapterError::MalformedPayload("score is required".into()))?;
        if !(0.0..=100.0).contains(&score_percent) {
            return Err(AdapterError::MalformedPayload(
                "score must be a percentage between 0 and 100".into(),
            ));
        }
        let confidence = score_percent / 100.0;
        let direction = match root.get("door").and_then(Value::as_str) {
            Some("entry") => "IN",
            Some("exit") => "OUT",
            _ => "UNKNOWN",
        };
        let sequence_number = root.get("seq").and_then(Value::as_u64);
        let credential_reference = if result == "MATCH" {
            let token = root
                .get("badge")
                .and_then(Value::as_object)
                .and_then(|b| b.get("uid"))
                .and_then(Value::as_str)
                .filter(|s| !s.trim().is_empty())
                .ok_or_else(|| {
                    AdapterError::MalformedPayload("badge.uid is required for a pass".into())
                })?;
            Some(opaque_identity_reference(ADAPTER_ID, token))
        } else {
            None
        };
        let metadata_value = serde_json::json!({
            "adapter": ADAPTER_ID,
            "vendor": VENDOR,
            "protocol": "MQTT",
            "simulated": true,
            "source_version": version,
        });
        let metadata = metadata_map(&metadata_value)?;
        let event_id = canonical_event_id(&context.device_code, ADAPTER_ID, &vendor_id);
        Ok(vec![BiometricEvent {
            event_id,
            vendor_event_reference: vendor_id,
            gate_code: context.gate_code.clone(),
            event_type: "VERIFICATION".into(),
            verification_result: Some(result.into()),
            credential_type: Some("FINGERPRINT".into()),
            credential_reference,
            confidence: Some(confidence),
            direction: Some(direction.into()),
            sequence_number,
            captured_at,
            metadata: Some(metadata),
        }])
    }
}
