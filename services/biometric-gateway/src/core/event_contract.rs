use std::collections::BTreeMap;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::core::AdapterError;

pub const FORBIDDEN_BIOMETRIC_KEYS: [&str; 11] = [
    "template",
    "raw_template",
    "biometric_template",
    "image",
    "image_base64",
    "frame",
    "embedding",
    "fingerprint",
    "face_data",
    "iris_data",
    "palm_data",
];

/// Transport-neutral raw observation handed to an adapter plugin. Protocol
/// adapters receive only bytes and allowlisted metadata attributes; no
/// arbitrary command/execution hooks are exposed.
#[derive(Debug, Clone)]
pub struct RawObservation {
    pub payload: Vec<u8>,
    pub content_type: Option<String>,
    pub topic: Option<String>,
    pub source: Option<String>,
    pub attributes: BTreeMap<String, String>,
    pub received_at: DateTime<Utc>,
}

impl RawObservation {
    pub fn from_json(value: &Value) -> Self {
        let payload = serde_json::to_vec(value).unwrap_or_default();
        Self {
            payload,
            content_type: Some("application/json".into()),
            topic: None,
            source: None,
            attributes: BTreeMap::new(),
            received_at: Utc::now(),
        }
    }

    pub fn from_bytes(payload: Vec<u8>) -> Self {
        Self {
            payload,
            content_type: None,
            topic: None,
            source: None,
            attributes: BTreeMap::new(),
            received_at: Utc::now(),
        }
    }
}

/// Per-normalization context. The gateway owns device identity and gate
/// assignment; adapters must use this context instead of trusting payload
/// identity/gate fields.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NormalizationContext {
    pub device_code: String,
    pub gate_code: String,
    pub adapter_id: String,
    pub max_payload_bytes: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AdapterDescriptor {
    pub adapter_id: String,
    pub vendor: String,
    pub protocol: crate::core::device_contract::ProtocolKind,
    pub adapter_version: String,
    pub supported_capabilities: Vec<crate::core::capability_contract::DeviceCapability>,
}

pub fn looks_like_forbidden_key(key: &str) -> bool {
    let lower = key.to_ascii_lowercase();
    FORBIDDEN_BIOMETRIC_KEYS
        .iter()
        .any(|forbidden| lower.contains(forbidden))
}

pub fn reject_forbidden_json(value: &Value) -> Result<(), AdapterError> {
    match find_forbidden_json(value, "") {
        Some(path) => Err(AdapterError::RawBiometricRejected(path)),
        None => Ok(()),
    }
}

fn find_forbidden_json(value: &Value, path: &str) -> Option<String> {
    match value {
        Value::Object(map) => {
            for (key, child) in map {
                let next = if path.is_empty() {
                    key.clone()
                } else {
                    format!("{path}.{key}")
                };
                if looks_like_forbidden_key(key) {
                    return Some(next);
                }
                if let Some(hit) = find_forbidden_json(child, &next) {
                    return Some(hit);
                }
            }
            None
        }
        Value::Array(items) => {
            for (index, child) in items.iter().enumerate() {
                let next = format!("{path}[{index}]");
                if let Some(hit) = find_forbidden_json(child, &next) {
                    return Some(hit);
                }
            }
            None
        }
        Value::String(text) => {
            let lower = text.to_ascii_lowercase();
            if lower.starts_with("data:") && (lower.contains("base64") || lower.contains("image")) {
                Some(format!("{path} (raw data URI)"))
            } else {
                None
            }
        }
        _ => None,
    }
}

pub fn payload_within_limit(raw: &RawObservation, context: &NormalizationContext) -> bool {
    raw.payload.len() <= context.max_payload_bytes
}

pub fn parse_json_payload(
    raw: &RawObservation,
    context: &NormalizationContext,
) -> Result<Value, AdapterError> {
    if !payload_within_limit(raw, context) {
        return Err(AdapterError::PayloadTooLarge(context.max_payload_bytes));
    }
    let value: Value = serde_json::from_slice(&raw.payload)
        .map_err(|e| AdapterError::MalformedPayload(format!("invalid JSON: {e}")))?;
    reject_forbidden_json(&value)?;
    Ok(value)
}

/// Deterministic opaque identity mapping. Vendor subject tokens never leave
/// the adapter in clear text or enter logs; the same token maps to the same
/// CEJOS reference across restarts.
pub fn opaque_identity_reference(adapter_id: &str, vendor_subject: &str) -> String {
    let digest = crate::auth::sha256_hex(vendor_subject.trim().as_bytes());
    format!("vref:{adapter_id}:{digest}")
}

/// Deterministic CEJOS event id from device + adapter + vendor event id. This
/// keeps retries idempotent across queue restarts while avoiding collisions
/// between vendors/devices.
pub fn canonical_event_id(device_code: &str, adapter_id: &str, vendor_event_id: &str) -> String {
    let digest =
        crate::auth::sha256_hex(format!("{device_code}:{adapter_id}:{vendor_event_id}").as_bytes());
    format!("ubda-{}", &digest[..32])
}

pub fn sanitize_metadata_value(value: &Value) -> Result<Value, AdapterError> {
    match value {
        Value::String(s) => {
            if s.len() > 512 {
                return Err(AdapterError::MalformedPayload(
                    "metadata string exceeds 512 chars".into(),
                ));
            }
            Ok(Value::String(s.clone()))
        }
        Value::Number(n) => Ok(Value::Number(n.clone())),
        Value::Bool(b) => Ok(Value::Bool(*b)),
        _ => Err(AdapterError::MalformedPayload(
            "metadata values must be string, number or boolean".into(),
        )),
    }
}

pub fn metadata_map<T: Serialize>(value: &T) -> Result<Map<String, Value>, AdapterError> {
    let raw = serde_json::to_value(value)
        .map_err(|e| AdapterError::MalformedPayload(format!("metadata encoding failed: {e}")))?;
    let object = raw
        .as_object()
        .ok_or_else(|| AdapterError::MalformedPayload("metadata must be an object".into()))?;
    let mut out = Map::new();
    for (key, child) in object {
        if looks_like_forbidden_key(key) {
            return Err(AdapterError::RawBiometricRejected(key.clone()));
        }
        out.insert(key.clone(), sanitize_metadata_value(child)?);
    }
    Ok(out)
}

const ALLOWED_EVENT_TYPES: [&str; 7] = [
    "VERIFICATION",
    "HEARTBEAT",
    "CONTROLLER_ACK",
    "TAMPER",
    "DOOR_STATE",
    "ACCESS_REQUEST",
    "GATE_FEEDBACK",
];
const ALLOWED_RESULTS: [&str; 4] = ["MATCH", "NO_MATCH", "ERROR", "LIVENESS_FAILED"];
const ALLOWED_CREDENTIAL_TYPES: [&str; 6] = [
    "FINGERPRINT",
    "FACE",
    "PALM",
    "IRIS",
    "CARD",
    "MULTI_FACTOR",
];
const ALLOWED_DIRECTIONS: [&str; 3] = ["IN", "OUT", "UNKNOWN"];

/// Validate the normalized CEJOS event contract before it reaches the queue
/// or backend. This mirrors the strict TypeScript Zod schema server-side.
pub fn validate_event(
    event: &crate::model::BiometricEvent,
    context: &NormalizationContext,
) -> Result<(), AdapterError> {
    if !crate::core::device_contract::is_safe_slug(&event.event_id, 8, 128) {
        return Err(AdapterError::ContractViolation(
            "event_id has an invalid format".into(),
        ));
    }
    if event.vendor_event_reference.trim().is_empty() || event.vendor_event_reference.len() > 200 {
        return Err(AdapterError::ContractViolation(
            "vendor_event_reference is required and must be <= 200 chars".into(),
        ));
    }
    // The gateway context owns gate assignment; an adapter must not redirect
    // an observation to another gate.
    if event.gate_code != context.gate_code {
        return Err(AdapterError::ContractViolation(
            "event gate_code does not match the registered device gate".into(),
        ));
    }
    if !ALLOWED_EVENT_TYPES.contains(&event.event_type.as_str()) {
        return Err(AdapterError::ContractViolation(
            "event_type is not part of the CEJOS event contract".into(),
        ));
    }
    if let Some(result) = &event.verification_result {
        if !ALLOWED_RESULTS.contains(&result.as_str()) {
            return Err(AdapterError::ContractViolation(
                "verification_result is invalid".into(),
            ));
        }
    }
    if let Some(credential_type) = &event.credential_type {
        if !ALLOWED_CREDENTIAL_TYPES.contains(&credential_type.as_str()) {
            return Err(AdapterError::ContractViolation(
                "credential_type is invalid".into(),
            ));
        }
    }
    // LIVENESS_FAILED is only meaningful when the adapter actually verified
    // liveness; reject it on credential types without liveness capability.
    if event.verification_result.as_deref() == Some("LIVENESS_FAILED") {
        let has_liveness = event
            .credential_type
            .as_deref()
            .is_some_and(|t| t == "FACE" || t == "IRIS" || t == "MULTI_FACTOR");
        if !has_liveness {
            return Err(AdapterError::ContractViolation(
                "LIVENESS_FAILED requires a liveness-capable credential type".into(),
            ));
        }
    }
    if let Some(direction) = &event.direction {
        if !ALLOWED_DIRECTIONS.contains(&direction.as_str()) {
            return Err(AdapterError::ContractViolation(
                "direction is invalid".into(),
            ));
        }
    }
    if let Some(confidence) = event.confidence {
        if !(0.0..=1.0).contains(&confidence) || !confidence.is_finite() {
            return Err(AdapterError::ContractViolation(
                "confidence must be between 0 and 1".into(),
            ));
        }
    }
    if let Some(reference) = &event.credential_reference {
        if reference.len() < 6
            || reference.len() > 512
            || reference.to_ascii_lowercase().starts_with("data:")
            || reference.to_ascii_lowercase().contains("base64")
        {
            return Err(AdapterError::RawBiometricRejected(
                "credential_reference must be an opaque reference".into(),
            ));
        }
    }
    if let Some(metadata) = &event.metadata {
        for (key, value) in metadata {
            if looks_like_forbidden_key(key) {
                return Err(AdapterError::RawBiometricRejected(key.clone()));
            }
            let scalar_ok = matches!(value, Value::String(_) | Value::Number(_) | Value::Bool(_));
            if !scalar_ok {
                return Err(AdapterError::ContractViolation(
                    "event metadata values must be scalar".into(),
                ));
            }
            if let Value::String(text) = value {
                let lower = text.to_ascii_lowercase();
                if lower.starts_with("data:") {
                    return Err(AdapterError::RawBiometricRejected(key.clone()));
                }
            }
        }
    }
    // Raw credential material must never be carried in the event metadata.
    let serialized = serde_json::to_value(event)
        .map_err(|e| AdapterError::ContractViolation(format!("serialization failed: {e}")))?;
    reject_forbidden_json(&serialized)?;
    Ok(())
}
