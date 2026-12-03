use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceEvent {
    pub event_id: Uuid,
    pub device_id: Uuid,
    pub timestamp: DateTime<Utc>,
    pub event_type: EventType,
    pub method: VerificationMethod,
    pub credential: Option<CredentialEvidence>,
    pub vendor_event_id: Option<String>,
    pub raw_metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum EventType {
    CredentialDetected,
    IdentityVerified,
    AccessGranted,
    AccessDenied,
    DoorOpened,
    DoorClosed,
    DeviceOnline,
    DeviceOffline,
    DeviceError,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum VerificationMethod {
    Rfid,
    Nfc,
    Fingerprint,
    Face,
    Qr,
    Pin,
    Mobile,
    Camera,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CredentialEvidence {
    pub credential_type: String,
    pub reference: String,
    pub confidence: Option<f32>,
}
