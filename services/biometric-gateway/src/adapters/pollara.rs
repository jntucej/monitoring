use chrono::{TimeZone, Utc};
use serde_json::{Map, Value};

use crate::core::adapter_registry::{AdapterError, AdapterPlugin};
use crate::core::capability_contract::DeviceCapability;
use crate::core::device_contract::ProtocolKind;
use crate::core::event_contract::{
    canonical_event_id, metadata_map, opaque_identity_reference, parse_json_payload,
    AdapterDescriptor, NormalizationContext, RawObservation,
};
use crate::model::BiometricEvent;

const ADAPTER_ID: &str = "sim.pollara-card.tcp";
const VENDOR: &str = "SIM-POLLARA";
const SCHEMA_VERSION: i64 = 3;

/// SIMULATED manufacturer #3: TCP/polling multi-factor (fingerprint + card)
/// terminal with a length-prefixed JSON payload. Deliberately distinct from
/// ACME (nested HTTP REST face) and ZYRA (flat MQTT fingerprint) to prove a
/// third adapter integrates without touching the CEJOS authorization engine.
#[derive(Debug, Default, Clone)]
pub struct SimulatedPollaraAdapter;

impl SimulatedPollaraAdapter {
    pub fn new() -> Self {
        Self
    }

    pub fn sample_payload(event_id: &str, subject_token: &str, liveness_passed: bool) -> Value {
        let mut root = Map::new();
        root.insert("v".into(), Value::from(SCHEMA_VERSION));
        root.insert("id".into(), Value::String(event_id.into()));
        root.insert("ts_unix".into(), Value::from(1_767_225_600i64));
        root.insert("kind".into(), Value::String("mf_verify".into()));
        root.insert(
            "outcome".into(),
            Value::String(
                if liveness_passed {
                    "pass"
                } else {
                    "liveness_fail"
                }
                .into(),
            ),
        );
        root.insert(
            "score".into(),
            Value::from(if liveness_passed { 0.92 } else { 0.11 }),
        );
        if liveness_passed {
            let mut subject = Map::new();
            subject.insert("fp_ref".into(), Value::String(subject_token.into()));
            subject.insert("card_ref".into(), Value::String(subject_token.into()));
            root.insert("subject".into(), Value::Object(subject));
        }
        root.insert("door".into(), Value::String("out".into()));
        root.insert("seq".into(), Value::from(42));
        Value::Object(root)
    }

    pub fn tcp_frame(payload: Value) -> Vec<u8> {
        let body = serde_json::to_vec(&payload).expect("JSON encodes");
        let mut framed = Vec::with_capacity(2 + body.len());
        framed.extend_from_slice(&(body.len() as u16).to_be_bytes());
        framed.extend_from_slice(&body);
        framed
    }
}

impl AdapterPlugin for SimulatedPollaraAdapter {
    fn descriptor(&self) -> AdapterDescriptor {
        AdapterDescriptor {
            adapter_id: ADAPTER_ID.into(),
            vendor: VENDOR.into(),
            protocol: ProtocolKind::Tcp,
            adapter_version: "0.1.0-sim".into(),
            supported_capabilities: vec![
                DeviceCapability::MultiFactorVerification,
                DeviceCapability::LivenessResult,
                DeviceCapability::ConfidenceScore,
                DeviceCapability::DirectionDetection,
                DeviceCapability::EventSequence,
                DeviceCapability::OfflineBuffering,
                DeviceCapability::Heartbeat,
                DeviceCapability::AccessRequest,
                DeviceCapability::AccessDecisionCallback,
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
                "normalization context adapter_id does not match POLLARA adapter".into(),
            ));
        }
        let root = parse_json_payload(raw, context)?;
        let version = root
            .get("v")
            .and_then(Value::as_i64)
            .ok_or_else(|| AdapterError::MalformedPayload("v is required".into()))?;
        if version != SCHEMA_VERSION {
            return Err(AdapterError::UnsupportedPayload(format!(
                "unsupported POLLARA payload version: {version}"
            )));
        }
        let vendor_id = root
            .get("id")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty() && value.len() <= 120)
            .ok_or_else(|| AdapterError::MalformedPayload("id is required".into()))?
            .to_string();
        let kind = root
            .get("kind")
            .and_then(Value::as_str)
            .ok_or_else(|| AdapterError::MalformedPayload("kind is required".into()))?;
        if kind != "mf_verify" {
            return Err(AdapterError::UnsupportedPayload(format!(
                "unsupported POLLARA event kind: {kind}"
            )));
        }
        let outcome = root
            .get("outcome")
            .and_then(Value::as_str)
            .ok_or_else(|| AdapterError::MalformedPayload("outcome is required".into()))?;
        let (result, liveness_failed) = match outcome {
            "pass" => ("MATCH", false),
            "liveness_fail" => ("LIVENESS_FAILED", true),
            "err" => ("ERROR", false),
            other => {
                return Err(AdapterError::UnsupportedPayload(format!(
                    "unsupported POLLARA outcome: {other}"
                )))
            }
        };
        let ts_unix = root
            .get("ts_unix")
            .and_then(Value::as_i64)
            .ok_or_else(|| AdapterError::MalformedPayload("ts_unix is required".into()))?;
        let captured_at = Utc
            .timestamp_opt(ts_unix, 0)
            .single()
            .ok_or_else(|| AdapterError::MalformedPayload("ts_unix is out of range".into()))?;
        let score = root
            .get("score")
            .and_then(Value::as_f64)
            .ok_or_else(|| AdapterError::MalformedPayload("score is required".into()))?;
        if !(0.0..=1.0).contains(&score) {
            return Err(AdapterError::MalformedPayload(
                "score must be between 0 and 1".into(),
            ));
        }
        let direction = match root.get("door").and_then(Value::as_str) {
            Some("in") => "IN",
            Some("out") => "OUT",
            _ => "UNKNOWN",
        };
        let sequence_number = root.get("seq").and_then(Value::as_u64);
        let credential_reference = if result == "MATCH" {
            let token = root
                .get("subject")
                .and_then(Value::as_object)
                .and_then(|s| s.get("fp_ref"))
                .and_then(Value::as_str)
                .filter(|s| !s.trim().is_empty())
                .ok_or_else(|| {
                    AdapterError::MalformedPayload("subject.fp_ref is required for a MATCH".into())
                })?;
            Some(opaque_identity_reference(ADAPTER_ID, token))
        } else {
            None
        };
        let mut metadata_value = serde_json::json!({
            "adapter": ADAPTER_ID,
            "vendor": VENDOR,
            "protocol": "TCP",
            "simulated": true,
            "source_version": version,
        });
        if liveness_failed {
            metadata_value
                .as_object_mut()
                .expect("json object")
                .insert("liveness_result".into(), Value::String("FAILED".into()));
        }
        let metadata = metadata_map(&metadata_value)?;
        let event_id = canonical_event_id(&context.device_code, ADAPTER_ID, &vendor_id);
        Ok(vec![BiometricEvent {
            event_id,
            vendor_event_reference: vendor_id,
            gate_code: context.gate_code.clone(),
            event_type: "VERIFICATION".into(),
            verification_result: Some(result.into()),
            credential_type: Some("MULTI_FACTOR".into()),
            credential_reference,
            confidence: Some(score),
            direction: Some(direction.into()),
            sequence_number,
            captured_at,
            metadata: Some(metadata),
        }])
    }
}
