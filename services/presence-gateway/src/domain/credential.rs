use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Credential {
    pub id: Uuid,
    pub person_id: Uuid,
    pub credential_type: CredentialType,
    pub external_reference: String,
    pub device_scope: Option<Uuid>,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CredentialType {
    Rfid,
    Nfc,
    Fingerprint,
    Face,
    Qr,
    Pin,
    Mobile,
}
