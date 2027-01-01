pub mod adapter_registry;
pub mod capability_contract;
pub mod compatibility;
pub mod conformance;
pub mod device_contract;
pub mod event_contract;
pub mod protocol_negotiation;

pub use adapter_registry::{AdapterError, AdapterPlugin, AdapterRegistry, RegistryError};
pub use capability_contract::{CapabilityPolicy, CapabilityStatus, DeviceCapability};
pub use compatibility::{
    matches_firmware_range, report_from_negotiation, CompatibilityReport,
    DeviceCompatibilityStatus, PartialStatus,
};
pub use device_contract::{DeviceDescriptor, DeviceModality, ProtocolKind};
pub use event_contract::{AdapterDescriptor, NormalizationContext, RawObservation};
