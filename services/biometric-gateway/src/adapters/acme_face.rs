use chrono::{DateTime, Utc};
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

const ADAPTER_ID: &str = "sim.acme-face.rest";
const VENDOR: &str = "SIM-ACME";
const SCHEMA: &str = "sim.acme-face.rest/v1";

/// SIMULATED manufacturer #1: HTTP REST face terminal with a verbose, nested
/// JSON payload. It exists solely to exercise the plugin contract; it is not a
/// port of any real vendor SDK and makes no hardware compatibility claim.
#[derive(Debug, Default, Clone)]
pub struct SimulatedAcmeFaceAdapter;

impl SimulatedAcmeFaceAdapter {
    pub fn new() -> Self {
        Self
    }

    pub fn sample_payload(event_id: &str, subject_token: &str, matched: bool) -> Value {
        let mut event = Map::new();
        event.insert("id".into(), Value::String(event_id.into()));
        event.insert(
            "kind".into(),
            Value::String(
                if matched {
                    "face.match"
                } else {
                    "face.nomatch"
                }
                .into(),
            ),
        );
        event.insert(
            "occurred_at".into(),
            Value::String("2026-01-01T00:00:00Z".into()),
        );
        event.insert("lane".into(), Value::String("IN".into()));
        let mut subject = Map::new();
        if matched {
            subject.insert("face_token".into(), Value::String(subject_token.into()));
        }
        event.insert("subject".into(), Value::Object(subject));
        let mut score = Map::new();
        score.insert("matched".into(), Value::Bool(matched));
        score.insert(
            "score".into(),
            Value::Number(serde_json::Number::from_f64(if matched { 0.97 } else { 0.21 }).unwrap()),
        );
        event.insert("match".into(), Value::Object(score));
        let mut root = Map::new();
        root.insert("schema".into(), Value::String(SCHEMA.into()));
        root.insert("event".into(), Value::Object(event));
        // Deliberately include an ignored identity/gate field to prove the
        // gateway context owns gate assignment.
        root.insert("gate_hint".into(), Value::String("UNTRUSTED".into()));
        Value::Object(root)
    }
}

impl AdapterPlugin for SimulatedAcmeFaceAdapter {
    fn descriptor(&self) -> AdapterDescriptor {
        AdapterDescriptor {
            adapter_id: ADAPTER_ID.into(),
            vendor: VENDOR.into(),
            protocol: ProtocolKind::HttpRest,
            adapter_version: "0.1.0-sim".into(),
            supported_capabilities: vec![
                DeviceCapability::FaceVerification,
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
                "normalization context adapter_id does not match ACME adapter".into(),
            ));
        }
        let root = parse_json_payload(raw, context)?;
        let schema = root
            .get("schema")
            .and_then(Value::as_str)
            .ok_or_else(|| AdapterError::MalformedPayload("schema is required".into()))?;
        if schema != SCHEMA {
            return Err(AdapterError::UnsupportedPayload(format!(
                "unsupported ACME schema: {schema}"
            )));
        }
        let event = root
            .get("event")
            .and_then(Value::as_object)
            .ok_or_else(|| AdapterError::MalformedPayload("event object is required".into()))?;
        let vendor_id = required_string(event, "id")?;
        if vendor_id.len() > 120 {
            return Err(AdapterError::MalformedPayload(
                "event.id exceeds 120 chars".into(),
            ));
        }
        let kind = required_string(event, "kind")?;
        let result = match kind.as_str() {
            "face.match" => "MATCH",
            "face.nomatch" => "NO_MATCH",
            "face.error" => "ERROR",
            other => {
                return Err(AdapterError::UnsupportedPayload(format!(
                    "unsupported ACME event kind: {other}"
                )))
            }
        };
        let occurred_at = required_string(event, "occurred_at")?;
        let captured_at: DateTime<Utc> = occurred_at
            .parse::<DateTime<Utc>>()
            .map_err(|_| AdapterError::MalformedPayload("occurred_at must be RFC3339".into()))?;
        let direction = match event.get("lane").and_then(Value::as_str) {
            Some("IN") => "IN",
            Some("OUT") => "OUT",
            _ => "UNKNOWN",
        };
        let confidence = event
            .get("match")
            .and_then(Value::as_object)
            .and_then(|m| m.get("score"))
            .and_then(Value::as_f64)
            .ok_or_else(|| AdapterError::MalformedPayload("match.score is required".into()))?;
        if !(0.0..=1.0).contains(&confidence) {
            return Err(AdapterError::MalformedPayload(
                "match.score must be between 0 and 1".into(),
            ));
        }
        let credential_reference = if result == "MATCH" {
            let token = event
                .get("subject")
                .and_then(Value::as_object)
                .and_then(|s| s.get("face_token"))
                .and_then(Value::as_str)
                .filter(|s| !s.trim().is_empty())
                .ok_or_else(|| {
                    AdapterError::MalformedPayload(
                        "subject.face_token is required for a MATCH".into(),
                    )
                })?;
            Some(opaque_identity_reference(ADAPTER_ID, token))
        } else {
            None
        };
        let metadata_value = serde_json::json!({
            "adapter": ADAPTER_ID,
            "vendor": VENDOR,
            "protocol": "HTTP_REST",
            "simulated": true,
            "source_schema": SCHEMA,
        });
        let metadata = metadata_map(&metadata_value)?;
        let event_id = canonical_event_id(&context.device_code, ADAPTER_ID, &vendor_id);
        let event = BiometricEvent {
            event_id,
            vendor_event_reference: vendor_id,
            gate_code: context.gate_code.clone(),
            event_type: "VERIFICATION".into(),
            verification_result: Some(result.into()),
            credential_type: Some("FACE".into()),
            credential_reference,
            confidence: Some(confidence),
            direction: Some(direction.into()),
            sequence_number: None,
            captured_at,
            metadata: Some(metadata),
        };
        Ok(vec![event])
    }
}

fn required_string(map: &Map<String, Value>, key: &str) -> Result<String, AdapterError> {
    map.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToString::to_string)
        .ok_or_else(|| AdapterError::MalformedPayload(format!("{key} is required")))
}
