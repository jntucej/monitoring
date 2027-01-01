use std::collections::BTreeSet;
use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Serialize};

use crate::core::DeviceCapability;

/// Transport family implemented by an adapter plugin. These are integration
/// boundaries, not claims that a particular vendor device speaks the protocol.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ProtocolKind {
    HttpRest,
    Webhook,
    Mqtt,
    Tcp,
    UsbSerial,
    VendorSdk,
    Osdp,
    Onvif,
}

impl ProtocolKind {
    pub const ALL: [ProtocolKind; 8] = [
        ProtocolKind::HttpRest,
        ProtocolKind::Webhook,
        ProtocolKind::Mqtt,
        ProtocolKind::Tcp,
        ProtocolKind::UsbSerial,
        ProtocolKind::VendorSdk,
        ProtocolKind::Osdp,
        ProtocolKind::Onvif,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            ProtocolKind::HttpRest => "HTTP_REST",
            ProtocolKind::Webhook => "WEBHOOK",
            ProtocolKind::Mqtt => "MQTT",
            ProtocolKind::Tcp => "TCP",
            ProtocolKind::UsbSerial => "USB_SERIAL",
            ProtocolKind::VendorSdk => "VENDOR_SDK",
            ProtocolKind::Osdp => "OSDP",
            ProtocolKind::Onvif => "ONVIF",
        }
    }
}

impl fmt::Display for ProtocolKind {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for ProtocolKind {
    type Err = String;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        match value.trim().to_ascii_uppercase().as_str() {
            "HTTP_REST" | "HTTP" | "REST" => Ok(ProtocolKind::HttpRest),
            "WEBHOOK" => Ok(ProtocolKind::Webhook),
            "MQTT" => Ok(ProtocolKind::Mqtt),
            "TCP" | "TCP_IP" => Ok(ProtocolKind::Tcp),
            "USB_SERIAL" | "SERIAL" | "USB" => Ok(ProtocolKind::UsbSerial),
            "VENDOR_SDK" | "SDK" => Ok(ProtocolKind::VendorSdk),
            "OSDP" => Ok(ProtocolKind::Osdp),
            "ONVIF" => Ok(ProtocolKind::Onvif),
            other => Err(format!("unknown protocol: {other}")),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DeviceModality {
    Face,
    Fingerprint,
    Palm,
    Iris,
    Card,
    MultiFactor,
}

impl DeviceModality {
    pub fn as_credential_type(self) -> &'static str {
        match self {
            DeviceModality::Face => "FACE",
            DeviceModality::Fingerprint => "FINGERPRINT",
            DeviceModality::Palm => "PALM",
            DeviceModality::Iris => "IRIS",
            DeviceModality::Card => "CARD",
            DeviceModality::MultiFactor => "MULTI_FACTOR",
        }
    }

    /// Whether this modality requires a liveness/presentation-attack-detection
    /// result to be trusted. Liveness can never be inferred from the presence
    /// of a face camera.
    pub fn requires_liveness(self) -> bool {
        matches!(self, DeviceModality::Face | DeviceModality::Iris)
    }
}

/// Device descriptor supplied during explicit/manual registration. Endpoint
/// references are opaque identifiers resolved by deployment configuration;
/// the descriptor never triggers active network scanning.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DeviceDescriptor {
    pub device_code: String,
    pub vendor: String,
    pub model: String,
    #[serde(default)]
    pub firmware_version: Option<String>,
    pub protocol: ProtocolKind,
    #[serde(default)]
    pub endpoint_ref: Option<String>,
    pub modalities: Vec<DeviceModality>,
    /// Raw capability names are validated by `validated_capabilities` so an
    /// unknown capability is rejected explicitly instead of silently ignored.
    pub capabilities: Vec<String>,
}

#[derive(Debug, thiserror::Error, Clone, PartialEq, Eq)]
pub enum DeviceContractError {
    #[error("device code must be 3-80 chars of letters, digits, '.', '_', ':', '-'")]
    InvalidDeviceCode,
    #[error("vendor is required")]
    MissingVendor,
    #[error("model is required")]
    MissingModel,
    #[error("at least one modality is required")]
    MissingModality,
    #[error("endpoint_ref must be an opaque reference, not a URL")]
    InvalidEndpointRef,
    #[error("capabilities must not be empty")]
    MissingCapabilities,
    #[error("unknown capability: {0}")]
    UnknownCapability(String),
}

impl DeviceDescriptor {
    pub fn validate(&self) -> Result<(), DeviceContractError> {
        if !is_safe_slug(&self.device_code, 3, 80) {
            return Err(DeviceContractError::InvalidDeviceCode);
        }
        if self.vendor.trim().is_empty() {
            return Err(DeviceContractError::MissingVendor);
        }
        if self.model.trim().is_empty() {
            return Err(DeviceContractError::MissingModel);
        }
        if self.modalities.is_empty() {
            return Err(DeviceContractError::MissingModality);
        }
        if let Some(endpoint) = &self.endpoint_ref {
            if endpoint.trim().is_empty()
                || endpoint.len() > 120
                || endpoint.contains("://")
                || endpoint.chars().any(char::is_whitespace)
            {
                return Err(DeviceContractError::InvalidEndpointRef);
            }
        }
        if self.capabilities.is_empty() {
            return Err(DeviceContractError::MissingCapabilities);
        }
        self.validated_capabilities()?;
        Ok(())
    }

    pub fn validated_capabilities(
        &self,
    ) -> Result<BTreeSet<DeviceCapability>, DeviceContractError> {
        let mut set = BTreeSet::new();
        for raw in &self.capabilities {
            let capability = DeviceCapability::from_str(raw)
                .map_err(|_| DeviceContractError::UnknownCapability(raw.clone()))?;
            set.insert(capability);
        }
        Ok(set)
    }

    pub fn vendor_key(&self) -> String {
        normalize_vendor(&self.vendor)
    }
}

pub fn normalize_vendor(vendor: &str) -> String {
    vendor.trim().to_ascii_lowercase()
}

/// Safe identifier check shared by device codes, adapter ids and similar
/// contract identifiers.
pub fn is_safe_slug(value: &str, min_len: usize, max_len: usize) -> bool {
    let len = value.len();
    len >= min_len
        && len <= max_len
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | ':' | '-'))
}
