use std::collections::BTreeMap;
use std::sync::Arc;

use chrono::{DateTime, Utc};

use crate::core::capability_contract::{CapabilityPolicy, DeviceCapability};
use crate::core::device_contract::{
    is_safe_slug, normalize_vendor, DeviceDescriptor, ProtocolKind,
};
use crate::core::event_contract::{AdapterDescriptor, NormalizationContext, RawObservation};
use crate::core::protocol_negotiation::NegotiationResult;
use crate::model::BiometricEvent;

#[derive(Debug, thiserror::Error, Clone, PartialEq, Eq)]
pub enum AdapterError {
    #[error("payload exceeds the configured limit of {0} bytes")]
    PayloadTooLarge(usize),
    #[error("malformed payload: {0}")]
    MalformedPayload(String),
    #[error("unsupported payload: {0}")]
    UnsupportedPayload(String),
    #[error("raw biometric material rejected: {0}")]
    RawBiometricRejected(String),
    #[error("unauthenticated payload: {0}")]
    Unauthenticated(String),
    #[error("event contract violation: {0}")]
    ContractViolation(String),
    #[error("capability not supported: {0}")]
    CapabilityNotSupported(String),
    #[error("adapter not registered for vendor '{vendor}' and protocol {protocol}")]
    AdapterNotFound {
        vendor: String,
        protocol: ProtocolKind,
    },
}

/// The single stable plugin interface every manufacturer/protocol adapter
/// implements. Adding a manufacturer means implementing this trait and
/// registering it; CEJOS authorization, storage and UI contracts stay intact.
pub trait AdapterPlugin: Send + Sync {
    fn descriptor(&self) -> AdapterDescriptor;

    fn normalize(
        &self,
        context: &NormalizationContext,
        raw: &RawObservation,
    ) -> Result<Vec<BiometricEvent>, AdapterError>;
}

#[derive(Debug, thiserror::Error, Clone, PartialEq, Eq)]
pub enum RegistryError {
    #[error("adapter descriptor is invalid: {0}")]
    InvalidDescriptor(String),
    #[error("adapter already registered for vendor '{vendor}' and protocol {protocol}")]
    DuplicateAdapter {
        vendor: String,
        protocol: ProtocolKind,
    },
    #[error("capability '{capability}' is not supported by adapter '{adapter_id}'")]
    CapabilityNotSupported {
        adapter_id: String,
        capability: DeviceCapability,
    },
    #[error("adapter not found: {0}")]
    AdapterNotFound(String),
}

#[derive(Clone, Default)]
pub struct AdapterRegistry {
    plugins: BTreeMap<(String, ProtocolKind), Arc<dyn AdapterPlugin>>,
}

impl std::fmt::Debug for AdapterRegistry {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AdapterRegistry")
            .field("adapters", &self.list_descriptors())
            .finish()
    }
}

impl AdapterRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn register(&mut self, plugin: Arc<dyn AdapterPlugin>) -> Result<(), RegistryError> {
        let descriptor = plugin.descriptor();
        validate_adapter_descriptor(&descriptor)?;
        let key = (normalize_vendor(&descriptor.vendor), descriptor.protocol);
        if self.plugins.contains_key(&key) {
            return Err(RegistryError::DuplicateAdapter {
                vendor: key.0,
                protocol: key.1,
            });
        }
        self.plugins.insert(key, plugin);
        Ok(())
    }

    pub fn resolve(
        &self,
        vendor: &str,
        protocol: ProtocolKind,
    ) -> Result<Arc<dyn AdapterPlugin>, AdapterError> {
        let key = (normalize_vendor(vendor), protocol);
        self.plugins
            .get(&key)
            .cloned()
            .ok_or(AdapterError::AdapterNotFound {
                vendor: key.0,
                protocol: key.1,
            })
    }

    pub fn resolve_by_adapter_id(
        &self,
        adapter_id: &str,
    ) -> Result<Arc<dyn AdapterPlugin>, AdapterError> {
        for plugin in self.plugins.values() {
            if plugin.descriptor().adapter_id == adapter_id {
                return Ok(Arc::clone(plugin));
            }
        }
        Err(AdapterError::AdapterNotFound {
            vendor: format!("adapter_id={adapter_id}"),
            protocol: ProtocolKind::HttpRest,
        })
    }

    pub fn list_descriptors(&self) -> Vec<AdapterDescriptor> {
        self.plugins
            .values()
            .map(|plugin| plugin.descriptor())
            .collect()
    }

    pub fn len(&self) -> usize {
        self.plugins.len()
    }

    pub fn is_empty(&self) -> bool {
        self.plugins.is_empty()
    }

    /// Verify every capability claimed by a device is supported by the
    /// selected adapter. This binds capability negotiation to the adapter
    /// manifest instead of trusting device self-declarations.
    pub fn validate_device_capabilities(
        &self,
        descriptor: &DeviceDescriptor,
        adapter: &AdapterDescriptor,
    ) -> Result<(), RegistryError> {
        let supported: std::collections::BTreeSet<_> =
            adapter.supported_capabilities.iter().copied().collect();
        for capability in descriptor
            .validated_capabilities()
            .map_err(|e| RegistryError::InvalidDescriptor(e.to_string()))?
        {
            if !supported.contains(&capability) {
                return Err(RegistryError::CapabilityNotSupported {
                    adapter_id: adapter.adapter_id.clone(),
                    capability,
                });
            }
        }
        Ok(())
    }
}

pub fn validate_adapter_descriptor(descriptor: &AdapterDescriptor) -> Result<(), RegistryError> {
    if !is_safe_slug(&descriptor.adapter_id, 3, 120) {
        return Err(RegistryError::InvalidDescriptor(
            "adapter_id must be 3-120 safe slug chars".into(),
        ));
    }
    if descriptor.vendor.trim().is_empty() {
        return Err(RegistryError::InvalidDescriptor(
            "vendor is required".into(),
        ));
    }
    if descriptor.adapter_version.trim().is_empty() {
        return Err(RegistryError::InvalidDescriptor(
            "adapter_version is required".into(),
        ));
    }
    if descriptor.supported_capabilities.is_empty() {
        return Err(RegistryError::InvalidDescriptor(
            "supported_capabilities must not be empty".into(),
        ));
    }
    // ONVIF is not a universal biometric protocol; it may only advertise
    // discovery capability and never biometric verification.
    if descriptor.protocol == ProtocolKind::Onvif
        && descriptor
            .supported_capabilities
            .iter()
            .any(|capability| capability.is_biometric_verification())
    {
        return Err(RegistryError::InvalidDescriptor(
            "ONVIF adapter cannot advertise biometric verification capabilities".into(),
        ));
    }
    Ok(())
}

/// Small helper for tests and onboarding: run a plugin once against a sample
/// observation, validating only contract-level invariants.
pub fn normalize_checked(
    plugin: &dyn AdapterPlugin,
    context: &NormalizationContext,
    raw: &RawObservation,
) -> Result<Vec<BiometricEvent>, AdapterError> {
    let events = plugin.normalize(context, raw)?;
    for event in &events {
        crate::core::event_contract::validate_event(event, context)?;
    }
    Ok(events)
}

/// Placeholder re-exports used by onboarding docs/tests to prove that a device
/// descriptor can be negotiated against a policy without core changes.
pub fn policy_allows_descriptor(
    descriptor: &DeviceDescriptor,
    policy: &CapabilityPolicy,
) -> Result<NegotiationResult, String> {
    crate::core::protocol_negotiation::negotiate_capabilities(descriptor, policy)
        .map_err(|e| e.to_string())
}

pub fn observation_stamp(raw: &RawObservation) -> DateTime<Utc> {
    raw.received_at
}
