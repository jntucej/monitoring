use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use hmac::{Hmac, Mac};
use sha2::Sha256;

use crate::core::device_contract::ProtocolKind;
use crate::core::event_contract::{reject_forbidden_json, RawObservation};
use crate::isolation::{IsolatedVendorSdk, SdkOperation, SdkRequest};
use crate::protocol::{
    ensure_protocol, require_attr, require_authenticated, InboundWireFrame, ProtocolDecoder,
    ProtocolError,
};
use crate::replay::ReplayGuard;

type HmacSha256 = Hmac<Sha256>;

fn ensure_size(len: usize, max: usize) -> Result<(), ProtocolError> {
    if len > max {
        Err(ProtocolError::PayloadTooLarge(max))
    } else {
        Ok(())
    }
}

fn raw_observation(frame: &InboundWireFrame) -> RawObservation {
    RawObservation {
        payload: frame.payload.clone(),
        content_type: Some("application/json".into()),
        topic: frame.topic.clone(),
        source: frame.source.clone(),
        attributes: frame.attributes.clone(),
        received_at: frame.received_at,
    }
}

/// HTTP REST adapter ingress. Device HMAC authentication is performed by the
/// existing device-auth boundary before frames reach this decoder; the flag
/// here prevents unauthenticated frames from being normalized accidentally.
#[derive(Debug, Clone)]
pub struct HttpRestDecoder {
    max_payload_bytes: usize,
    path: String,
}

impl HttpRestDecoder {
    pub fn new(max_payload_bytes: usize, path: impl Into<String>) -> Self {
        Self {
            max_payload_bytes,
            path: path.into(),
        }
    }
}

impl ProtocolDecoder for HttpRestDecoder {
    fn protocol(&self) -> ProtocolKind {
        ProtocolKind::HttpRest
    }

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError> {
        ensure_protocol(ProtocolKind::HttpRest, frame.protocol)?;
        ensure_size(frame.payload.len(), self.max_payload_bytes)?;
        require_authenticated(&frame.attributes)?;
        let method = require_attr(&frame.attributes, "method")?;
        if !method.eq_ignore_ascii_case("POST") {
            return Err(ProtocolError::Unsupported(format!(
                "HTTP method {method} is not allowed for event ingest"
            )));
        }
        let path = require_attr(&frame.attributes, "path")?;
        if path != self.path {
            return Err(ProtocolError::Unsupported(format!(
                "unexpected HTTP path: {path}"
            )));
        }
        if let Some(content_type) = frame.attributes.get("content_type") {
            if !content_type
                .to_ascii_lowercase()
                .starts_with("application/json")
            {
                return Err(ProtocolError::Unsupported(
                    "only application/json event payloads are accepted".into(),
                ));
            }
        }
        if frame.payload.is_empty() {
            return Err(ProtocolError::Malformed("empty HTTP body".into()));
        }
        Ok(raw_observation(&frame))
    }
}

/// Signed webhook decoder. Requires HMAC-SHA256 over
/// `timestamp\nnonce\npayload`, bounded clock skew, and replay-guard nonce
/// uniqueness. Signing uses a per-endpoint secret, not a browser session.
pub struct WebhookDecoder {
    secret: Vec<u8>,
    max_payload_bytes: usize,
    max_skew_seconds: i64,
    replay: Mutex<ReplayGuard>,
}

impl std::fmt::Debug for WebhookDecoder {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("WebhookDecoder")
            .field("max_payload_bytes", &self.max_payload_bytes)
            .field("max_skew_seconds", &self.max_skew_seconds)
            .finish()
    }
}

pub fn sign_webhook(secret: &str, timestamp: i64, nonce: &str, payload: &[u8]) -> String {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC accepts any key");
    mac.update(format!("{timestamp}\n{nonce}\n").as_bytes());
    mac.update(payload);
    hex::encode(mac.finalize().into_bytes())
}

impl WebhookDecoder {
    pub fn new(secret: impl Into<String>, max_payload_bytes: usize) -> Self {
        Self {
            secret: secret.into().into_bytes(),
            max_payload_bytes,
            max_skew_seconds: 300,
            replay: Mutex::new(ReplayGuard::default_guard()),
        }
    }

    pub fn with_max_skew(mut self, seconds: i64) -> Self {
        self.max_skew_seconds = seconds.abs();
        self
    }
}

impl ProtocolDecoder for WebhookDecoder {
    fn protocol(&self) -> ProtocolKind {
        ProtocolKind::Webhook
    }

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError> {
        ensure_protocol(ProtocolKind::Webhook, frame.protocol)?;
        ensure_size(frame.payload.len(), self.max_payload_bytes)?;
        let timestamp_text = require_attr(&frame.attributes, "timestamp")?;
        let timestamp: i64 = timestamp_text
            .parse()
            .map_err(|_| ProtocolError::Unauthenticated("invalid timestamp".into()))?;
        let now = frame.received_at.timestamp();
        if (now - timestamp).abs() > self.max_skew_seconds {
            return Err(ProtocolError::Unauthenticated(
                "timestamp outside allowed skew".into(),
            ));
        }
        let nonce = require_attr(&frame.attributes, "nonce")?;
        let signature = require_attr(&frame.attributes, "signature")?;
        let provided = hex::decode(signature)
            .map_err(|_| ProtocolError::Unauthenticated("signature is not hex".into()))?;
        let mut mac = HmacSha256::new_from_slice(&self.secret).expect("HMAC accepts any key");
        mac.update(format!("{timestamp}\n{nonce}\n").as_bytes());
        mac.update(&frame.payload);
        mac.verify_slice(&provided)
            .map_err(|_| ProtocolError::Unauthenticated("invalid webhook signature".into()))?;
        let replay_key = format!("webhook:{nonce}");
        self.replay
            .lock()
            .map_err(|_| ProtocolError::ConnectionFailed("replay guard poisoned".into()))?
            .check_and_record(&replay_key, frame.received_at)
            .map_err(|e| ProtocolError::ReplayDetected(e.to_string()))?;
        if frame.payload.is_empty() {
            return Err(ProtocolError::Malformed("empty webhook payload".into()));
        }
        Ok(raw_observation(&frame))
    }
}

/// MQTT ingress. Topic must be explicitly allowlisted (optionally with a
/// `{device}` placeholder), TLS/authentication attributes are mandatory, and
/// retained messages are rejected. No broker connection is opened here.
#[derive(Debug, Clone)]
pub struct MqttDecoder {
    max_payload_bytes: usize,
    topic_patterns: Vec<String>,
}

impl MqttDecoder {
    pub fn new(max_payload_bytes: usize, topic_patterns: Vec<String>) -> Self {
        Self {
            max_payload_bytes,
            topic_patterns,
        }
    }
}

impl ProtocolDecoder for MqttDecoder {
    fn protocol(&self) -> ProtocolKind {
        ProtocolKind::Mqtt
    }

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError> {
        ensure_protocol(ProtocolKind::Mqtt, frame.protocol)?;
        ensure_size(frame.payload.len(), self.max_payload_bytes)?;
        if frame.attributes.get("tls").map(String::as_str) != Some("true") {
            return Err(ProtocolError::Unauthenticated(
                "MQTT transport must be TLS-protected".into(),
            ));
        }
        require_authenticated(&frame.attributes)?;
        if frame.attributes.get("retained").map(String::as_str) == Some("true") {
            return Err(ProtocolError::Unsupported(
                "retained MQTT messages are rejected".into(),
            ));
        }
        let topic = frame
            .topic
            .as_deref()
            .ok_or_else(|| ProtocolError::Malformed("MQTT topic is required".into()))?;
        let device_code = frame
            .attributes
            .get("device_code")
            .map(String::as_str)
            .unwrap_or("");
        let allowed = self.topic_patterns.iter().any(|pattern| {
            let expected = pattern.replace("{device}", device_code);
            expected == topic
        });
        if !allowed {
            return Err(ProtocolError::Unauthenticated(format!(
                "MQTT topic '{topic}' is not allowlisted"
            )));
        }
        if topic.contains('+') || topic.contains('#') {
            return Err(ProtocolError::Unsupported(
                "wildcard MQTT topics are not accepted".into(),
            ));
        }
        if frame.payload.is_empty() {
            return Err(ProtocolError::Malformed("empty MQTT payload".into()));
        }
        Ok(raw_observation(&frame))
    }
}

/// TCP ingress using a strict 2-byte big-endian length prefix. Extra or
/// missing bytes are rejected; no TLS negotiation or arbitrary command is
/// executed by this decoder (a deployment terminates TLS in front of it).
#[derive(Debug, Clone)]
pub struct TcpDecoder {
    max_payload_bytes: usize,
}

impl TcpDecoder {
    pub fn new(max_payload_bytes: usize) -> Self {
        Self { max_payload_bytes }
    }
}

impl ProtocolDecoder for TcpDecoder {
    fn protocol(&self) -> ProtocolKind {
        ProtocolKind::Tcp
    }

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError> {
        ensure_protocol(ProtocolKind::Tcp, frame.protocol)?;
        ensure_size(frame.payload.len(), self.max_payload_bytes + 2)?;
        require_authenticated(&frame.attributes)?;
        if frame.payload.len() < 2 {
            return Err(ProtocolError::Malformed("missing TCP frame length".into()));
        }
        let declared = u16::from_be_bytes([frame.payload[0], frame.payload[1]]) as usize;
        if declared > self.max_payload_bytes {
            return Err(ProtocolError::PayloadTooLarge(self.max_payload_bytes));
        }
        let body = &frame.payload[2..];
        if body.len() != declared {
            return Err(ProtocolError::Malformed(format!(
                "TCP frame length mismatch: declared {declared}, actual {}",
                body.len()
            )));
        }
        if body.is_empty() {
            return Err(ProtocolError::Malformed("empty TCP payload".into()));
        }
        let mut observation = raw_observation(&frame);
        observation.payload = body.to_vec();
        Ok(observation)
    }
}

/// USB/Serial local driver boundary. The driver is a local allowlisted
/// component that marks frames as authorized; the decoder strips a fixed
/// framing prefix and rejects anything else.
#[derive(Debug, Clone)]
pub struct UsbSerialDecoder {
    max_payload_bytes: usize,
}

impl UsbSerialDecoder {
    pub fn new(max_payload_bytes: usize) -> Self {
        Self { max_payload_bytes }
    }
}

impl ProtocolDecoder for UsbSerialDecoder {
    fn protocol(&self) -> ProtocolKind {
        ProtocolKind::UsbSerial
    }

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError> {
        ensure_protocol(ProtocolKind::UsbSerial, frame.protocol)?;
        ensure_size(frame.payload.len(), self.max_payload_bytes)?;
        if frame
            .attributes
            .get("driver_authorized")
            .map(String::as_str)
            != Some("true")
        {
            return Err(ProtocolError::Unauthenticated(
                "local driver has not authorized this serial frame".into(),
            ));
        }
        let mut body = frame.payload.as_slice();
        while body.ends_with(b"\r") || body.ends_with(b"\n") {
            body = &body[..body.len() - 1];
        }
        let prefix = b"BIOMETRIC:";
        if !body.starts_with(prefix) {
            return Err(ProtocolError::Malformed(
                "serial frame must start with BIOMETRIC:".into(),
            ));
        }
        let body = &body[prefix.len()..];
        if body.is_empty() {
            return Err(ProtocolError::Malformed("empty serial payload".into()));
        }
        let mut observation = raw_observation(&frame);
        observation.payload = body.to_vec();
        Ok(observation)
    }
}

/// Vendor SDK boundary. Bytes are handed to an isolated worker implementing
/// `IsolatedVendorSdk`; the decoder itself never loads a shared library or
/// spawns a process.
pub struct VendorSdkDecoder {
    max_payload_bytes: usize,
    sdk: Arc<dyn IsolatedVendorSdk>,
}

impl std::fmt::Debug for VendorSdkDecoder {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("VendorSdkDecoder")
            .field("max_payload_bytes", &self.max_payload_bytes)
            .field("sdk", &self.sdk.sdk_name())
            .finish()
    }
}

impl VendorSdkDecoder {
    pub fn new(max_payload_bytes: usize, sdk: Arc<dyn IsolatedVendorSdk>) -> Self {
        Self {
            max_payload_bytes,
            sdk,
        }
    }
}

impl ProtocolDecoder for VendorSdkDecoder {
    fn protocol(&self) -> ProtocolKind {
        ProtocolKind::VendorSdk
    }

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError> {
        ensure_protocol(ProtocolKind::VendorSdk, frame.protocol)?;
        ensure_size(frame.payload.len(), self.max_payload_bytes)?;
        require_authenticated(&frame.attributes)?;
        if frame.payload.is_empty() {
            return Err(ProtocolError::Malformed("empty SDK payload".into()));
        }
        let request = SdkRequest {
            operation: SdkOperation::ExtractCanonicalEvent {
                max_payload_bytes: self.max_payload_bytes,
            },
            payload: frame.payload.clone(),
            attributes: frame.attributes.clone(),
            received_at: frame.received_at,
        };
        self.sdk
            .execute(request)
            .map_err(|e| ProtocolError::ConnectionFailed(e.to_string()))
    }
}

/// OSDP ingress for compatible access-control panels. Only frames already
/// decrypted/authenticated over an OSDP secure channel are accepted, and the
/// gateway extracts the fixed `OSDP1:` application envelope; it does not send
/// arbitrary OSDP commands to a controller.
#[derive(Debug, Clone)]
pub struct OsdpDecoder {
    max_payload_bytes: usize,
}

impl OsdpDecoder {
    pub fn new(max_payload_bytes: usize) -> Self {
        Self { max_payload_bytes }
    }
}

impl ProtocolDecoder for OsdpDecoder {
    fn protocol(&self) -> ProtocolKind {
        ProtocolKind::Osdp
    }

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError> {
        ensure_protocol(ProtocolKind::Osdp, frame.protocol)?;
        ensure_size(frame.payload.len(), self.max_payload_bytes)?;
        if frame.attributes.get("secure_channel").map(String::as_str) != Some("true") {
            return Err(ProtocolError::Unauthenticated(
                "OSDP secure channel is required".into(),
            ));
        }
        require_authenticated(&frame.attributes)?;
        let prefix = b"OSDP1:";
        if !frame.payload.starts_with(prefix) {
            return Err(ProtocolError::Malformed(
                "OSDP application frame must start with OSDP1:".into(),
            ));
        }
        let body = &frame.payload[prefix.len()..];
        if body.is_empty() {
            return Err(ProtocolError::Malformed("empty OSDP payload".into()));
        }
        let mut observation = raw_observation(&frame);
        observation.payload = body.to_vec();
        Ok(observation)
    }
}

/// ONVIF is camera discovery/metadata only. This decoder accepts only
/// discovery messages and rejects biometric verification fields; capability
/// negotiation separately forbids ONVIF adapter biometric capabilities.
#[derive(Debug, Clone)]
pub struct OnvifDecoder {
    max_payload_bytes: usize,
}

impl OnvifDecoder {
    pub fn new(max_payload_bytes: usize) -> Self {
        Self { max_payload_bytes }
    }
}

impl ProtocolDecoder for OnvifDecoder {
    fn protocol(&self) -> ProtocolKind {
        ProtocolKind::Onvif
    }

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError> {
        ensure_protocol(ProtocolKind::Onvif, frame.protocol)?;
        ensure_size(frame.payload.len(), self.max_payload_bytes)?;
        if frame.attributes.get("message_type").map(String::as_str) != Some("camera_discovery") {
            return Err(ProtocolError::Unsupported(
                "ONVIF decoder only accepts camera_discovery metadata".into(),
            ));
        }
        let value: serde_json::Value = serde_json::from_slice(&frame.payload)
            .map_err(|e| ProtocolError::Malformed(format!("invalid ONVIF JSON: {e}")))?;
        reject_forbidden_json(&value)
            .map_err(|e| ProtocolError::Unsupported(format!("ONVIF payload rejected: {e}")))?;
        let kind = value.get("kind").and_then(serde_json::Value::as_str);
        if kind != Some("camera_discovery") {
            return Err(ProtocolError::Unsupported(
                "ONVIF payload kind must be camera_discovery".into(),
            ));
        }
        for forbidden in ["event_type", "verification_result", "credential_reference"] {
            if value.get(forbidden).is_some() {
                return Err(ProtocolError::Unsupported(
                    "ONVIF cannot carry biometric verification fields".into(),
                ));
            }
        }
        let mut observation = raw_observation(&frame);
        observation
            .attributes
            .insert("onvif_scope".into(), "discovery_only".into());
        Ok(observation)
    }
}

/// Helper used by tests to build attribute maps without boilerplate.
pub fn attrs(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
    pairs
        .iter()
        .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
        .collect()
}
