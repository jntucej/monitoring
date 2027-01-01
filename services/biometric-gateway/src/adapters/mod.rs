pub mod acme_face;
pub mod pollara;
pub mod zyra_finger;

pub use acme_face::SimulatedAcmeFaceAdapter;
pub use pollara::SimulatedPollaraAdapter;
pub use zyra_finger::SimulatedZyraFingerAdapter;

use std::sync::Arc;

use crate::core::adapter_registry::AdapterPlugin;
use crate::core::AdapterRegistry;

/// Registers the two simulated vendor plugins used by conformance tests and
/// the hardware-free simulator. No claim is made that these payload formats
/// match any real manufacturer product.
pub fn register_simulated_vendors(registry: &mut AdapterRegistry) -> Result<(), String> {
    registry
        .register(Arc::new(SimulatedAcmeFaceAdapter::new()))
        .map_err(|e| e.to_string())?;
    registry
        .register(Arc::new(SimulatedZyraFingerAdapter::new()))
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// Convenience accessor used by tests and the CLI simulator.
pub fn simulated_acme_plugin() -> Arc<dyn AdapterPlugin> {
    Arc::new(SimulatedAcmeFaceAdapter::new())
}

pub fn simulated_zyra_plugin() -> Arc<dyn AdapterPlugin> {
    Arc::new(SimulatedZyraFingerAdapter::new())
}

pub fn simulated_pollara_plugin() -> Arc<dyn AdapterPlugin> {
    Arc::new(SimulatedPollaraAdapter::new())
}
