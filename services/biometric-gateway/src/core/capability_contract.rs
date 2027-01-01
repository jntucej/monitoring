use std::collections::BTreeSet;
use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Serialize};

use crate::core::device_contract::ProtocolKind;

/// Strict, finite capability vocabulary. A vendor adapter can only advertise
/// or negotiate one of these capabilities; unknown names are rejected.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DeviceCapability {
    FaceVerification,
    FingerprintVerification,
    PalmVerification,
    IrisVerification,
    CardVerification,
    MultiFactorVerification,
    LivenessResult,
    AccessRequest,
    AccessDecisionCallback,
    DeviceHealth,
    EventPush,
    EventPoll,
    OfflineEventBuffer,
    EnrollmentReference,
    DoorStatus,
    GateFeedback,
    ConfidenceScore,
    DirectionDetection,
    OfflineBuffering,
    EventSequence,
    TamperReporting,
    DoorState,
    Heartbeat,
    RemoteUnlock,
    OsdpSecureChannel,
    OnvifDiscovery,
}

impl DeviceCapability {
    pub const ALL: [DeviceCapability; 26] = [
        DeviceCapability::FaceVerification,
        DeviceCapability::FingerprintVerification,
        DeviceCapability::PalmVerification,
        DeviceCapability::IrisVerification,
        DeviceCapability::CardVerification,
        DeviceCapability::MultiFactorVerification,
        DeviceCapability::LivenessResult,
        DeviceCapability::AccessRequest,
        DeviceCapability::AccessDecisionCallback,
        DeviceCapability::DeviceHealth,
        DeviceCapability::EventPush,
        DeviceCapability::EventPoll,
        DeviceCapability::OfflineEventBuffer,
        DeviceCapability::EnrollmentReference,
        DeviceCapability::DoorStatus,
        DeviceCapability::GateFeedback,
        DeviceCapability::ConfidenceScore,
        DeviceCapability::DirectionDetection,
        DeviceCapability::OfflineBuffering,
        DeviceCapability::EventSequence,
        DeviceCapability::TamperReporting,
        DeviceCapability::DoorState,
        DeviceCapability::Heartbeat,
        DeviceCapability::RemoteUnlock,
        DeviceCapability::OsdpSecureChannel,
        DeviceCapability::OnvifDiscovery,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            DeviceCapability::FaceVerification => "FACE_VERIFICATION",
            DeviceCapability::FingerprintVerification => "FINGERPRINT_VERIFICATION",
            DeviceCapability::PalmVerification => "PALM_VERIFICATION",
            DeviceCapability::IrisVerification => "IRIS_VERIFICATION",
            DeviceCapability::CardVerification => "CARD_VERIFICATION",
            DeviceCapability::MultiFactorVerification => "MULTI_FACTOR_VERIFICATION",
            DeviceCapability::LivenessResult => "LIVENESS_RESULT",
            DeviceCapability::AccessRequest => "ACCESS_REQUEST",
            DeviceCapability::AccessDecisionCallback => "ACCESS_DECISION_CALLBACK",
            DeviceCapability::DeviceHealth => "DEVICE_HEALTH",
            DeviceCapability::EventPush => "EVENT_PUSH",
            DeviceCapability::EventPoll => "EVENT_POLL",
            DeviceCapability::OfflineEventBuffer => "OFFLINE_EVENT_BUFFER",
            DeviceCapability::EnrollmentReference => "ENROLLMENT_REFERENCE",
            DeviceCapability::DoorStatus => "DOOR_STATUS",
            DeviceCapability::GateFeedback => "GATE_FEEDBACK",
            DeviceCapability::ConfidenceScore => "CONFIDENCE_SCORE",
            DeviceCapability::DirectionDetection => "DIRECTION_DETECTION",
            DeviceCapability::OfflineBuffering => "OFFLINE_BUFFERING",
            DeviceCapability::EventSequence => "EVENT_SEQUENCE",
            DeviceCapability::TamperReporting => "TAMPER_REPORTING",
            DeviceCapability::DoorState => "DOOR_STATE",
            DeviceCapability::Heartbeat => "HEARTBEAT",
            DeviceCapability::RemoteUnlock => "REMOTE_UNLOCK",
            DeviceCapability::OsdpSecureChannel => "OSDP_SECURE_CHANNEL",
            DeviceCapability::OnvifDiscovery => "ONVIF_DISCOVERY",
        }
    }

    /// ONVIF is camera discovery/metadata only and is explicitly not allowed
    /// to advertise biometric verification capabilities.
    pub fn is_biometric_verification(self) -> bool {
        matches!(
            self,
            DeviceCapability::FaceVerification
                | DeviceCapability::FingerprintVerification
                | DeviceCapability::PalmVerification
                | DeviceCapability::IrisVerification
        )
    }

    /// Capabilities that are only meaningful for access-control flows.
    pub fn is_access_control(self) -> bool {
        matches!(
            self,
            DeviceCapability::AccessRequest
                | DeviceCapability::AccessDecisionCallback
                | DeviceCapability::DoorStatus
                | DeviceCapability::GateFeedback
        )
    }
}

impl fmt::Display for DeviceCapability {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for DeviceCapability {
    type Err = String;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        match value.trim().to_ascii_uppercase().as_str() {
            "FACE_VERIFICATION" | "FACE_MATCH" => Ok(DeviceCapability::FaceVerification),
            "FINGERPRINT_VERIFICATION" | "FINGERPRINT_MATCH" => {
                Ok(DeviceCapability::FingerprintVerification)
            }
            "PALM_VERIFICATION" => Ok(DeviceCapability::PalmVerification),
            "IRIS_VERIFICATION" => Ok(DeviceCapability::IrisVerification),
            "CARD_VERIFICATION" => Ok(DeviceCapability::CardVerification),
            "MULTI_FACTOR_VERIFICATION" => Ok(DeviceCapability::MultiFactorVerification),
            "LIVENESS_RESULT" | "LIVENESS_DETECTION" => Ok(DeviceCapability::LivenessResult),
            "ACCESS_REQUEST" => Ok(DeviceCapability::AccessRequest),
            "ACCESS_DECISION_CALLBACK" => Ok(DeviceCapability::AccessDecisionCallback),
            "DEVICE_HEALTH" => Ok(DeviceCapability::DeviceHealth),
            "EVENT_PUSH" => Ok(DeviceCapability::EventPush),
            "EVENT_POLL" => Ok(DeviceCapability::EventPoll),
            "OFFLINE_EVENT_BUFFER" => Ok(DeviceCapability::OfflineEventBuffer),
            "ENROLLMENT_REFERENCE" => Ok(DeviceCapability::EnrollmentReference),
            "DOOR_STATUS" => Ok(DeviceCapability::DoorStatus),
            "GATE_FEEDBACK" => Ok(DeviceCapability::GateFeedback),
            "CONFIDENCE_SCORE" => Ok(DeviceCapability::ConfidenceScore),
            "DIRECTION_DETECTION" => Ok(DeviceCapability::DirectionDetection),
            "OFFLINE_BUFFERING" => Ok(DeviceCapability::OfflineBuffering),
            "EVENT_SEQUENCE" => Ok(DeviceCapability::EventSequence),
            "TAMPER_REPORTING" => Ok(DeviceCapability::TamperReporting),
            "DOOR_STATE" => Ok(DeviceCapability::DoorState),
            "HEARTBEAT" => Ok(DeviceCapability::Heartbeat),
            "REMOTE_UNLOCK" => Ok(DeviceCapability::RemoteUnlock),
            "OSDP_SECURE_CHANNEL" => Ok(DeviceCapability::OsdpSecureChannel),
            "ONVIF_DISCOVERY" => Ok(DeviceCapability::OnvifDiscovery),
            other => Err(format!("unknown capability: {other}")),
        }
    }
}

/// Distinguish "supported by adapter manifest" from "verified by hardware or
/// conformance suite". A capability claimed in an adapter manifest is only
/// supported; it must not be reported verified unless a dedicated test
/// (including hardware evidence) has run.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CapabilityStatus {
    /// Not claimed by the adapter manifest.
    Unsupported,
    /// Claimed by the adapter manifest but not yet exercised by tests.
    Unverified,
    /// Exercised by offline conformance tests; physical hardware not yet
    /// validated.
    SimulatorTested,
    /// Exercised against real hardware; firmware/model evidence on file.
    HardwareTested,
    /// Accepted by a CEJOS release gate; the only status that may be used for
    /// compatibility claims.
    Accepted,
}

impl CapabilityStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            CapabilityStatus::Unsupported => "UNSUPPORTED",
            CapabilityStatus::Unverified => "UNVERIFIED",
            CapabilityStatus::SimulatorTested => "SIMULATOR_TESTED",
            CapabilityStatus::HardwareTested => "HARDWARE_TESTED",
            CapabilityStatus::Accepted => "ACCEPTED",
        }
    }
}

/// Adapter manifest plus conformance/hardware-evidence status. `UNIVERSALLY_COMPATIBLE`
/// is never a valid status; use `HardwareTested`/`Accepted` instead.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdapterCompatibilityReport {
    pub adapter_id: String,
    pub adapter_version: String,
    pub vendor: String,
    pub protocol: crate::core::device_contract::ProtocolKind,
    pub status: CapabilityStatus,
    pub known_limitations: Vec<String>,
}

impl AdapterCompatibilityReport {
    /// Reject the one status that would imply universal compatibility without
    /// hardware evidence.
    pub fn assert_honest(&self) -> Result<(), String> {
        if self.status == CapabilityStatus::Accepted
            && !self.known_limitations.is_empty()
            && self
                .known_limitations
                .iter()
                .any(|l| l.starts_with("universal"))
        {
            return Err("universal compatibility claim requires hardware evidence".into());
        }
        Ok(())
    }
}

/// Deployment-controlled allowlist. Every negotiated capability must be in
/// `allowed_capabilities`; devices advertising anything else are rejected.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CapabilityPolicy {
    pub allowed_protocols: Vec<ProtocolKind>,
    pub allowed_capabilities: Vec<DeviceCapability>,
    #[serde(default)]
    pub required_capabilities: Vec<DeviceCapability>,
    pub max_payload_bytes: usize,
    pub allow_remote_unlock: bool,
    /// Must remain false. The UBDA gateway performs no active network scan.
    pub allow_network_discovery: bool,
}

#[derive(Debug, thiserror::Error, Clone, PartialEq, Eq)]
pub enum CapabilityPolicyError {
    #[error("capability policy must allow at least one protocol")]
    NoProtocols,
    #[error("capability policy must allow at least one capability")]
    NoCapabilities,
    #[error("max_payload_bytes must be between 1024 and 1048576")]
    InvalidPayloadLimit,
    #[error("required capabilities must be a subset of allowed capabilities")]
    RequiredNotAllowed,
    #[error("active network discovery is not supported by the UBDA gateway")]
    NetworkDiscoveryForbidden,
    #[error("remote unlock requires an explicit policy opt-in and is disabled by default")]
    RemoteUnlockNotSupported,
}

impl CapabilityPolicy {
    pub fn validate(&self) -> Result<(), CapabilityPolicyError> {
        if self.allowed_protocols.is_empty() {
            return Err(CapabilityPolicyError::NoProtocols);
        }
        if self.allowed_capabilities.is_empty() {
            return Err(CapabilityPolicyError::NoCapabilities);
        }
        if !(1024..=1_048_576).contains(&self.max_payload_bytes) {
            return Err(CapabilityPolicyError::InvalidPayloadLimit);
        }
        if self.allow_network_discovery {
            return Err(CapabilityPolicyError::NetworkDiscoveryForbidden);
        }
        if self.allow_remote_unlock {
            return Err(CapabilityPolicyError::RemoteUnlockNotSupported);
        }
        let allowed: BTreeSet<_> = self.allowed_capabilities.iter().copied().collect();
        if self
            .required_capabilities
            .iter()
            .any(|required| !allowed.contains(required))
        {
            return Err(CapabilityPolicyError::RequiredNotAllowed);
        }
        Ok(())
    }

    pub fn allowed_set(&self) -> BTreeSet<DeviceCapability> {
        self.allowed_capabilities.iter().copied().collect()
    }

    pub fn required_set(&self) -> BTreeSet<DeviceCapability> {
        self.required_capabilities.iter().copied().collect()
    }
}
