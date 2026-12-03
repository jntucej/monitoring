use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PresenceEvent {
    pub id: Uuid,
    pub person_id: Uuid,
    pub device_id: Uuid,
    pub location_id: Option<Uuid>,
    pub timestamp: DateTime<Utc>,
    pub method: String,
    pub confidence: f32,
    pub evidence_event_id: Uuid,
    pub decision: PresenceDecision,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PresenceDecision {
    Present,
    Rejected,
    Unknown,
}
