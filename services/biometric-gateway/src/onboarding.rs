use crate::core::adapter_registry::{AdapterError, AdapterRegistry, RegistryError};
use crate::core::capability_contract::{CapabilityPolicy, CapabilityPolicyError};
use crate::core::device_contract::{is_safe_slug, DeviceContractError, DeviceDescriptor};
use crate::core::event_contract::{AdapterDescriptor, NormalizationContext};
use crate::core::protocol_negotiation::{negotiate_with_adapter, NegotiationResult};

/// Device discovery is deliberately manual/explicit. There is no active
/// network-scanning method in this module or anywhere in the gateway.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DiscoveryMode {
    ManualOnly,
}

#[derive(Debug, Default)]
pub struct ManualDiscovery {
    candidates: Vec<DeviceDescriptor>,
}

impl ManualDiscovery {
    pub fn new() -> Self {
        Self {
            candidates: Vec::new(),
        }
    }

    pub fn mode(&self) -> DiscoveryMode {
        DiscoveryMode::ManualOnly
    }

    /// Register a candidate supplied by an operator or provisioning QR code.
    /// The descriptor is validated for safe opaque references and capabilities.
    pub fn add_explicit(&mut self, descriptor: DeviceDescriptor) -> Result<(), OnboardingError> {
        descriptor.validate()?;
        self.candidates.push(descriptor);
        Ok(())
    }

    pub fn candidates(&self) -> &[DeviceDescriptor] {
        &self.candidates
    }
}

#[derive(Debug, Clone)]
pub struct ProvisionedDevice {
    pub descriptor: DeviceDescriptor,
    pub adapter: AdapterDescriptor,
    pub negotiation: NegotiationResult,
    pub context: NormalizationContext,
}

#[derive(Debug, thiserror::Error)]
pub enum OnboardingError {
    #[error("invalid capability policy: {0}")]
    Policy(#[from] CapabilityPolicyError),
    #[error("invalid device descriptor: {0}")]
    Descriptor(#[from] DeviceContractError),
    #[error("invalid gate code")]
    InvalidGateCode,
    #[error("adapter resolution failed: {0}")]
    Adapter(#[from] AdapterError),
    #[error("adapter registry error: {0}")]
    Registry(#[from] RegistryError),
    #[error("capability negotiation failed: {0}")]
    Negotiation(String),
    #[error("device is not compatible with the deployment policy: {0:?}")]
    Incompatible(NegotiationResult),
}

/// Onboard a device using only its explicit descriptor. Verifies policy,
/// adapter registration, adapter capability support and strict capability
/// allowlisting; returns a context whose gate assignment is owned by CEJOS
/// rather than by the vendor payload.
pub fn onboard_device(
    registry: &AdapterRegistry,
    policy: &CapabilityPolicy,
    descriptor: DeviceDescriptor,
    gate_code: impl Into<String>,
) -> Result<ProvisionedDevice, OnboardingError> {
    policy.validate()?;
    descriptor.validate()?;
    let gate_code = gate_code.into();
    if !is_safe_slug(&gate_code, 2, 80) {
        return Err(OnboardingError::InvalidGateCode);
    }
    let plugin = registry.resolve(&descriptor.vendor, descriptor.protocol)?;
    let adapter = plugin.descriptor();
    registry.validate_device_capabilities(&descriptor, &adapter)?;
    let negotiation = negotiate_with_adapter(&descriptor, &adapter, policy)
        .map_err(OnboardingError::Negotiation)?;
    if !negotiation.compatible {
        return Err(OnboardingError::Incompatible(negotiation));
    }
    let context = NormalizationContext {
        device_code: descriptor.device_code.clone(),
        gate_code,
        adapter_id: adapter.adapter_id.clone(),
        max_payload_bytes: policy.max_payload_bytes,
    };
    Ok(ProvisionedDevice {
        descriptor,
        adapter,
        negotiation,
        context,
    })
}
