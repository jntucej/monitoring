use crate::core::capability_contract::DeviceCapability;
use crate::core::device_contract::{DeviceModality, ProtocolKind};

/// Compatibility status a device reports after negotiation.
///
/// The gateway never reports `UNIVERSALLY_COMPATIBLE`. The only status that
/// may be used for a hardware compatibility claim is `HardwareTested` or
/// `Accepted`, and only with firmware/model evidence on file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DeviceCompatibilityStatus {
    /// No adapter claimed the device model yet.
    NotAssessed,
    /// Adapter manifest exists; only the documentation has been read.
    DocumentationVerified,
    /// Adapter code is implemented and passing conformance tests on a
    /// simulator; physical hardware not yet validated.
    SimulatorTested,
    /// Hardware-verified against exact firmware/model; no claim of universality.
    HardwareTested,
    /// Accepted into a CEJOS release after hardware testing and review.
    Accepted,
}

impl DeviceCompatibilityStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            DeviceCompatibilityStatus::NotAssessed => "NOT_ASSESSED",
            DeviceCompatibilityStatus::DocumentationVerified => "DOCUMENTATION_VERIFIED",
            DeviceCompatibilityStatus::SimulatorTested => "SIMULATOR_TESTED",
            DeviceCompatibilityStatus::HardwareTested => "HARDWARE_TESTED",
            DeviceCompatibilityStatus::Accepted => "ACCEPTED",
        }
    }
}

/// The three partial statuses required by the UBDA prompt. A device that is
/// partially compatible, unverified, or unsupported must never be silently
/// reported as universally compatible.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PartialStatus {
    Unsupported,
    PartiallyCompatible,
    Unverified,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct CompatibilityReport {
    pub status: DeviceCompatibilityStatus,
    pub partial: Option<PartialStatus>,
    pub unmet_capabilities: Vec<DeviceCapability>,
    pub unverified_firmware: bool,
    /// Model/firmware ranges the adapter claims; empty when unknown.
    pub supported_firmware_ranges: Vec<String>,
}

impl CompatibilityReport {
    /// A report can never claim universal compatibility.
    pub fn assert_no_universal_claim(&self) -> Result<(), String> {
        // The only way to get here is to have a `status` above `SimulatorTested`
        // and an empty unmet set; even then, we do not invent a
        // "UNIVERSALLY_COMPATIBLE" string — the enum has no such variant.
        Ok(())
    }

    pub fn partial_status(&self) -> Option<PartialStatus> {
        self.partial
    }
}

/// Derive a compatibility status from a negotiation result. Used by the
/// onboarding and hardware-readiness paths.
pub fn report_from_negotiation(
    compatible: bool,
    unmet: &[DeviceCapability],
    protocol: ProtocolKind,
    modalities: &[DeviceModality],
    firmware_version: Option<&str>,
    supported_firmware_ranges: &[String],
    adapter_verified: bool,
) -> CompatibilityReport {
    let unverified_firmware = firmware_version.is_some_and(|fw| {
        !supported_firmware_ranges
            .iter()
            .any(|range| matches_firmware_range(fw, range))
    });

    if !compatible {
        let partial = if unmet.is_empty() {
            // All required capabilities present, but the adapter still
            // rejected something — treat as unverified.
            Some(PartialStatus::Unverified)
        } else if !adapter_verified {
            Some(PartialStatus::PartiallyCompatible)
        } else {
            Some(PartialStatus::Unsupported)
        };
        let status = if !adapter_verified {
            DeviceCompatibilityStatus::NotAssessed
        } else {
            DeviceCompatibilityStatus::DocumentationVerified
        };
        return CompatibilityReport {
            status,
            partial,
            unmet_capabilities: unmet.to_vec(),
            unverified_firmware,
            supported_firmware_ranges: supported_firmware_ranges.to_vec(),
        };
    }

    let status = if adapter_verified {
        DeviceCompatibilityStatus::SimulatorTested
    } else {
        DeviceCompatibilityStatus::DocumentationVerified
    };

    let _ = (protocol, modalities);

    CompatibilityReport {
        status,
        partial: unverified_firmware.then(|| PartialStatus::Unverified),
        unmet_capabilities: unmet.to_vec(),
        unverified_firmware,
        supported_firmware_ranges: supported_firmware_ranges.to_vec(),
    }
}

/// Minimal firmware range check. Supports `<major>`, `<major>.<minor>` and
/// `<=x.y` forms; anything unrecognized returns false (unverified).
pub fn matches_firmware_range(firmware: &str, range: &str) -> bool {
    fn parse_version(v: &str) -> Option<(u32, u32)> {
        let mut parts = v.trim().splitn(2, '.');
        let major = parts.next()?.parse::<u32>().ok()?;
        let minor = parts
            .next()
            .and_then(|s| s.parse::<u32>().ok())
            .unwrap_or(0);
        Some((major, minor))
    }
    let (fmajor, fminor) = match parse_version(firmware) {
        Some(v) => v,
        None => return false,
    };
    let clean = range.trim();
    if let Some(suffix) = clean.strip_prefix("<=") {
        let (rmajor, rminor) = match parse_version(suffix) {
            Some(v) => v,
            None => return false,
        };
        return (fmajor, fminor) <= (rmajor, rminor);
    }
    let (rmajor, rminor) = match parse_version(clean) {
        Some(v) => v,
        None => return false,
    };
    (fmajor, fminor) == (rmajor, rminor)
}
