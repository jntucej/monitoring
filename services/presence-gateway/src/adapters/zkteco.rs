use async_trait::async_trait;
use anyhow::Result;
use crate::adapters::{DeviceAdapter, DeviceHealth};
use crate::domain::{capability::Capability, device::{Device, TransportType}, event::DeviceEvent};

pub struct ZktecoAdapter;

impl ZktecoAdapter {
    pub fn new() -> Self { Self }
}

#[async_trait]
impl DeviceAdapter for ZktecoAdapter {
    fn adapter_id(&self) -> &'static str { "zkteco-tcp" }
    fn vendor(&self) -> &'static str { "ZKTeco" }
    fn supports(&self, device: &Device) -> bool {
        device.vendor.eq_ignore_ascii_case("ZKTeco")
    }
    async fn discover(&self) -> Result<Vec<Device>> { Ok(vec![]) }
    async fn connect(&mut self, _device: &Device) -> Result<()> { Ok(()) }
    async fn disconnect(&mut self) -> Result<()> { Ok(()) }
    async fn get_capabilities(&self) -> Result<Vec<Capability>> {
        Ok(vec![Capability::Fingerprint, Capability::Rfid, Capability::DoorRelay])
    }
    async fn health_check(&self) -> Result<DeviceHealth> {
        Ok(DeviceHealth { online: true, latency_ms: 25, firmware: Some("ZK-Bio-v4.1".into()) })
    }
    async fn read_events(&self) -> Result<Vec<DeviceEvent>> { Ok(vec![]) }
    async fn configure(&self, _config: serde_json::Value) -> Result<()> { Ok(()) }
}
