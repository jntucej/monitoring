use async_trait::async_trait;
use anyhow::Result;

use crate::domain::{
    capability::Capability,
    device::Device,
    event::DeviceEvent,
};

#[async_trait]
pub trait DeviceAdapter: Send + Sync {
    fn adapter_id(&self) -> &'static str;
    fn vendor(&self) -> &'static str;
    fn supports(&self, device: &Device) -> bool;
    async fn discover(&self) -> Result<Vec<Device>>;
    async fn connect(&mut self, device: &Device) -> Result<()>;
    async fn disconnect(&mut self) -> Result<()>;
    async fn get_capabilities(&self) -> Result<Vec<Capability>>;
    async fn health_check(&self) -> Result<DeviceHealth>;
    async fn read_events(&self) -> Result<Vec<DeviceEvent>>;
    async fn configure(&self, config: serde_json::Value) -> Result<()>;
}

#[derive(Debug, Clone)]
pub struct DeviceHealth {
    pub online: bool,
    pub latency_ms: u64,
    pub firmware: Option<String>,
}

pub mod generic_http;
pub mod zkteco;

pub use generic_http::GenericHttpAdapter;
pub use zkteco::ZktecoAdapter;
