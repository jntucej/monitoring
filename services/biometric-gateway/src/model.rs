use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Map;

/// Event envelope accepted by `POST /api/biometric/events`.
/// Contains an opaque credential reference only — never a raw template/image.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BiometricEvent {
    pub event_id: String,
    pub vendor_event_reference: String,
    pub gate_code: String,
    pub event_type: String,
    pub verification_result: Option<String>,
    pub credential_type: Option<String>,
    pub credential_reference: Option<String>,
    pub confidence: Option<f64>,
    pub direction: Option<String>,
    pub sequence_number: Option<u64>,
    pub captured_at: DateTime<Utc>,
    #[serde(default)]
    pub metadata: Option<Map<String, serde_json::Value>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Heartbeat {
    pub reported_at: DateTime<Utc>,
    pub status: String,
    pub latency_ms: Option<u64>,
    pub uptime_seconds: Option<u64>,
    pub queue_depth: Option<u64>,
    pub firmware_version: Option<String>,
    pub metrics: Option<Map<String, serde_json::Value>>,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PendingCommand {
    pub id: String,
    pub decision_id: String,
    pub gate_id: String,
    pub device_id: Option<String>,
    pub command_type: String,
    pub status: String,
    pub idempotency_key: String,
    pub physical_proof: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandAck {
    pub command_id: String,
    pub status: String,
    pub occurred_at: Option<DateTime<Utc>>,
    pub error_code: Option<String>,
    pub error_message: Option<String>,
    pub metrics: Option<Map<String, serde_json::Value>>,
}

#[derive(Debug, Clone, Serialize)]
pub struct HealthSnapshot {
    pub status: String,
    pub device_code: String,
    pub queue_depth: usize,
    pub uptime_seconds: u64,
    pub last_success_at: Option<DateTime<Utc>>,
    pub last_error: Option<String>,
}
