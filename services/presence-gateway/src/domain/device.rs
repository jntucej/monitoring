use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Device {
    pub id: Uuid,
    pub external_id: Option<String>,
    pub vendor: String,
    pub model: Option<String>,
    pub serial_number: Option<String>,
    pub firmware: Option<String>,
    pub adapter: String,
    pub transport: TransportType,
    pub address: Option<String>,
    pub capabilities: Vec<String>,
    pub location: DeviceLocation,
    pub status: DeviceStatus,
    pub trust: TrustLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TransportType {
    Tcp,
    Http,
    Https,
    Mqtt,
    Usb,
    Serial,
    Onvif,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DeviceStatus {
    Discovered,
    PendingApproval,
    Provisioning,
    Online,
    Offline,
    Degraded,
    Disabled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TrustLevel {
    Unknown,
    Discovered,
    Approved,
    Trusted,
    Quarantined,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceLocation {
    pub campus_id: Option<Uuid>,
    pub building_id: Option<Uuid>,
    pub floor: Option<String>,
    pub zone_id: Option<Uuid>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
}
