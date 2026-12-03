use async_trait::async_trait;
use anyhow::Result;
use crate::adapters::{DeviceAdapter, DeviceHealth};
use crate::domain::{capability::Capability, device::{Device, DeviceLocation, DeviceStatus, TransportType, TrustLevel}, event::DeviceEvent};

pub struct GenericHttpAdapter {
    client: reqwest::Client,
}

impl GenericHttpAdapter {
    pub fn new() -> Self {
        Self { client: reqwest::Client::new() }
    }
}

#[async_trait]
impl DeviceAdapter for GenericHttpAdapter {
    fn adapter_id(&self) -> &'static str { "generic-http" }
    fn vendor(&self) -> &'static str { "Generic" }
    fn supports(&self, device: &Device) -> matches!(device.transport, TransportType::Http | TransportType::Https) {
        device.adapter == "generic-http"
    }
    async fn discover(&self) -> Result<Vec<Device>> { Ok(vec![]) }
    async fn connect(&mut self, _device: &Device) -> Result<()> { Ok(()) }
    async fn disconnect(&mut self) -> Result<()> { Ok(()) }
    async fn get_capabilities(&self) -> Result<Vec<Capability>> {
        Ok(vec![Capability::Rfid, Capability::CardReader])
    }
    async fn health_check(&self) -> Result<DeviceHealth> {
        Ok(DeviceHealth { online: true, latency_ms: 12, firmware: Some("1.0.0".into()) })
    }
    async fn read_events(&self) -> Result<Vec<DeviceEvent>> { Ok(vec![]) }
    async fn configure(&self, _config: serde_json::Value) -> Result<()> { Ok(()) }
}
