use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use crate::core::capability_contract::{CapabilityPolicy, DeviceCapability};
use crate::core::device_contract::{DeviceContractError, DeviceDescriptor};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NegotiationResult {
    pub compatible: bool,
    pub protocol_allowed: bool,
    pub adapter_capable: bool,
    pub effective_capabilities: Vec<DeviceCapability>,
    pub denied_capabilities: Vec<DeviceCapability>,
    pub missing_required: Vec<DeviceCapability>,
    pub unsupported_by_adapter: Vec<DeviceCapability>,
    pub policy_violations: Vec<String>,
}

/// Pure capability negotiation. Strict allowlisting: a device is compatible
/// only if its protocol is allowed, every advertised capability is allowed and
/// supported by its adapter, and every required capability is present.
pub fn negotiate_capabilities(
    descriptor: &DeviceDescriptor,
    policy: &CapabilityPolicy,
) -> Result<NegotiationResult, DeviceContractError> {
    descriptor.validate()?;
    let device_caps = descriptor.validated_capabilities()?;
    negotiate_validated(&device_caps, descriptor.protocol, policy)
        .map_err(|message| DeviceContractError::UnknownCapability(message))
}

pub fn negotiate_validated(
    device_caps: &BTreeSet<DeviceCapability>,
    protocol: crate::core::device_contract::ProtocolKind,
    policy: &CapabilityPolicy,
) -> Result<NegotiationResult, String> {
    let mut violations = Vec::new();
    let protocol_allowed = policy.allowed_protocols.contains(&protocol);
    if !protocol_allowed {
        violations.push(format!("protocol {protocol} is not allowed by policy"));
    }
    let allowed = policy.allowed_set();
    let required = policy.required_set();
    let effective: BTreeSet<_> = device_caps.intersection(&allowed).copied().collect();
    let denied: Vec<_> = device_caps.difference(&allowed).copied().collect();
    if !denied.is_empty() {
        violations.push(format!(
            "capabilities outside allowlist: {}",
            denied
                .iter()
                .map(ToString::to_string)
                .collect::<Vec<_>>()
                .join(", ")
        ));
    }
    let missing_required: Vec<_> = required.difference(device_caps).copied().collect();
    if !missing_required.is_empty() {
        violations.push(format!(
            "missing required capabilities: {}",
            missing_required
                .iter()
                .map(ToString::to_string)
                .collect::<Vec<_>>()
                .join(", ")
        ));
    }
    if protocol == crate::core::device_contract::ProtocolKind::Onvif
        && device_caps
            .iter()
            .any(|capability| capability.is_biometric_verification())
    {
        violations.push("ONVIF cannot be used for biometric verification".into());
    }
    let compatible = violations.is_empty();
    Ok(NegotiationResult {
        compatible,
        protocol_allowed,
        adapter_capable: true,
        effective_capabilities: effective.into_iter().collect(),
        denied_capabilities: denied,
        missing_required,
        unsupported_by_adapter: Vec::new(),
        policy_violations: violations,
    })
}

/// Same negotiation after verifying adapter manifest support. Used by device
/// discovery/registration so devices cannot claim capabilities their adapter
/// did not implement.
pub fn negotiate_with_adapter(
    descriptor: &DeviceDescriptor,
    adapter: &crate::core::event_contract::AdapterDescriptor,
    policy: &CapabilityPolicy,
) -> Result<NegotiationResult, String> {
    descriptor.validate().map_err(|e| e.to_string())?;
    let device_caps = descriptor
        .validated_capabilities()
        .map_err(|e| e.to_string())?;
    let mut result = negotiate_validated(&device_caps, descriptor.protocol, policy)?;
    if descriptor.protocol != adapter.protocol {
        result.compatible = false;
        result.adapter_capable = false;
        result.policy_violations.push(format!(
            "device protocol {} does not match adapter protocol {}",
            descriptor.protocol, adapter.protocol
        ));
    }
    if adapter.protocol == crate::core::device_contract::ProtocolKind::Onvif
        && adapter
            .supported_capabilities
            .iter()
            .any(|capability| capability.is_biometric_verification())
    {
        result.compatible = false;
        result.adapter_capable = false;
        result
            .policy_violations
            .push("ONVIF adapter cannot advertise biometric verification capabilities".into());
    }
    let adapter_supported: BTreeSet<_> = adapter.supported_capabilities.iter().copied().collect();
    let unsupported: Vec<_> = device_caps
        .difference(&adapter_supported)
        .copied()
        .collect();
    if !unsupported.is_empty() {
        result.unsupported_by_adapter = unsupported;
        result.adapter_capable = false;
        result.compatible = false;
        result
            .policy_violations
            .push("adapter does not implement all advertised capabilities".into());
    }
    Ok(result)
}
