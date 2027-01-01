pub mod connection;
pub mod decoders;

pub use connection::{ConnectionManager, ConnectionState, ProtocolConnection, SimulatedConnection};
pub use decoders::{
    sign_webhook, HttpRestDecoder, MqttDecoder, OnvifDecoder, OsdpDecoder, TcpDecoder,
    UsbSerialDecoder, VendorSdkDecoder, WebhookDecoder,
};

use std::collections::BTreeMap;

use chrono::{DateTime, Utc};

use crate::core::device_contract::ProtocolKind;
use crate::core::event_contract::RawObservation;

/// Protocol-neutral inbound frame. Decoders only receive bytes and
/// allowlisted metadata; they cannot open sockets, spawn processes or invoke
/// arbitrary interpreter/protocol commands.
#[derive(Debug, Clone)]
pub struct InboundWireFrame {
    pub protocol: ProtocolKind,
    pub payload: Vec<u8>,
    pub topic: Option<String>,
    pub source: Option<String>,
    pub attributes: BTreeMap<String, String>,
    pub received_at: DateTime<Utc>,
}

impl InboundWireFrame {
    pub fn new(
        protocol: ProtocolKind,
        payload: Vec<u8>,
        attributes: BTreeMap<String, String>,
    ) -> Self {
        Self {
            protocol,
            payload,
            topic: None,
            source: None,
            attributes,
            received_at: Utc::now(),
        }
    }
}

#[derive(Debug, thiserror::Error, Clone, PartialEq, Eq)]
pub enum ProtocolError {
    #[error("protocol mismatch: decoder handles {expected}, frame is {actual}")]
    ProtocolMismatch {
        expected: ProtocolKind,
        actual: ProtocolKind,
    },
    #[error("connection is disconnected")]
    Disconnected,
    #[error("connection or adapter failed: {0}")]
    ConnectionFailed(String),
    #[error("unauthenticated frame: {0}")]
    Unauthenticated(String),
    #[error("replay detected: {0}")]
    ReplayDetected(String),
    #[error("frame exceeds configured payload limit of {0} bytes")]
    PayloadTooLarge(usize),
    #[error("malformed frame: {0}")]
    Malformed(String),
    #[error("unsupported protocol feature: {0}")]
    Unsupported(String),
}

/// One decoder per protocol family. All implementations are deterministic and
/// offline; they validate framing/authentication metadata and convert bytes to
/// a `RawObservation` for the registered vendor adapter.
pub trait ProtocolDecoder: Send + Sync {
    fn protocol(&self) -> ProtocolKind;

    fn decode(&self, frame: InboundWireFrame) -> Result<RawObservation, ProtocolError>;
}

pub fn ensure_protocol(expected: ProtocolKind, actual: ProtocolKind) -> Result<(), ProtocolError> {
    if expected == actual {
        Ok(())
    } else {
        Err(ProtocolError::ProtocolMismatch { expected, actual })
    }
}

pub fn require_attr<'a>(
    attributes: &'a BTreeMap<String, String>,
    key: &str,
) -> Result<&'a str, ProtocolError> {
    attributes
        .get(key)
        .map(String::as_str)
        .ok_or_else(|| ProtocolError::Unauthenticated(format!("missing attribute '{key}'")))
}

pub fn require_authenticated(attributes: &BTreeMap<String, String>) -> Result<(), ProtocolError> {
    if attributes.get("device_authenticated").map(String::as_str) == Some("true") {
        Ok(())
    } else {
        Err(ProtocolError::Unauthenticated(
            "per-device authentication has not been established".into(),
        ))
    }
}
