use crate::adapters::{DeviceAdapter, GenericHttpAdapter, ZktecoAdapter};
use crate::domain::device::Device;

pub struct AdapterRegistry {
    adapters: Vec<Box<dyn DeviceAdapter>>,
}

impl AdapterRegistry {
    pub fn new() -> Self {
        Self {
            adapters: vec![
                Box::new(ZktecoAdapter::new()),
                Box::new(GenericHttpAdapter::new()),
            ],
        }
    }

    pub fn find_adapter(&self, device: &Device) -> Option<&dyn DeviceAdapter> {
        self.adapters
            .iter()
            .find(|adapter| adapter.supports(device))
            .map(|a| a.as_ref())
    }
}
