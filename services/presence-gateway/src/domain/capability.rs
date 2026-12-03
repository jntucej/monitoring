use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum Capability {
    Rfid,
    Nfc,
    Fingerprint,
    Face,
    Qr,
    Pin,
    Camera,
    DoorRelay,
    Turnstile,
    Temperature,
    PresenceSensor,
    CardReader,
}
