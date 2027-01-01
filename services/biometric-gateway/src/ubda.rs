use std::collections::{BTreeMap, VecDeque};
use std::sync::Arc;

use chrono::{DateTime, Utc};

use crate::adapter::BiometricAdapter;
use crate::core::adapter_registry::{
    normalize_checked, AdapterError, AdapterPlugin, AdapterRegistry,
};
use crate::core::capability_contract::CapabilityPolicy;
use crate::core::device_contract::DeviceDescriptor;
use crate::core::event_contract::{validate_event, NormalizationContext, RawObservation};
use crate::core::protocol_negotiation::NegotiationResult;
use crate::health::{DeviceHealthSnapshot, HealthMonitor};
use crate::model::BiometricEvent;
use crate::onboarding::{onboard_device, OnboardingError, ProvisionedDevice};
use crate::protocol::{InboundWireFrame, ProtocolDecoder, ProtocolError};
use crate::replay::{ReplayError, ReplayGuard};

#[derive(Debug, thiserror::Error)]
pub enum RuntimeError {
    #[error("capability policy invalid: {0}")]
    Policy(#[from] crate::core::capability_contract::CapabilityPolicyError),
    #[error("onboarding failed: {0}")]
    Onboarding(#[from] OnboardingError),
    #[error("adapter failed: {0}")]
    Adapter(#[from] AdapterError),
    #[error("protocol frame failed: {0}")]
    Protocol(#[from] ProtocolError),
    #[error("replay protection rejected the observation: {0}")]
    Replay(#[from] ReplayError),
    #[error("device '{0}' is not onboarded")]
    DeviceNotOnboarded(String),
    #[error("event contract rejected the normalized event: {0}")]
    EventContract(AdapterError),
}

/// Runtime for the Universal Biometric Device Adapter layer. It owns explicit
/// device onboarding, adapter resolution, normalization, replay protection and
/// health, while reusing the existing `BiometricAdapter`/`Gateway`/durable
/// queue/transport without changing CEJOS authorization, storage or UI.
pub struct UbdaRuntime {
    registry: AdapterRegistry,
    policy: CapabilityPolicy,
    devices: BTreeMap<String, ProvisionedDevice>,
    health: HealthMonitor,
    replay: ReplayGuard,
}

impl UbdaRuntime {
    pub fn new(registry: AdapterRegistry, policy: CapabilityPolicy) -> Result<Self, RuntimeError> {
        policy.validate()?;
        Ok(Self {
            registry,
            policy,
            devices: BTreeMap::new(),
            health: HealthMonitor::default_monitor(),
            replay: ReplayGuard::default_guard(),
        })
    }

    pub fn registry(&self) -> &AdapterRegistry {
        &self.registry
    }

    pub fn policy(&self) -> &CapabilityPolicy {
        &self.policy
    }

    pub fn onboard(
        &mut self,
        descriptor: DeviceDescriptor,
        gate_code: impl Into<String>,
    ) -> Result<ProvisionedDevice, RuntimeError> {
        let provisioned = onboard_device(&self.registry, &self.policy, descriptor, gate_code)?;
        self.devices
            .insert(provisioned.context.device_code.clone(), provisioned.clone());
        Ok(provisioned)
    }

    pub fn device(&self, device_code: &str) -> Option<&ProvisionedDevice> {
        self.devices.get(device_code)
    }

    pub fn negotiation(&self, device_code: &str) -> Option<&NegotiationResult> {
        self.devices
            .get(device_code)
            .map(|device| &device.negotiation)
    }

    /// Normalize one raw observation for an onboarded device. Adapter errors
    /// mark the device degraded without panicking or affecting other devices.
    pub fn ingest_observation(
        &mut self,
        device_code: &str,
        raw: &RawObservation,
    ) -> Result<Vec<BiometricEvent>, RuntimeError> {
        let now = Utc::now();
        let (context, adapter_id) = match self.devices.get(device_code) {
            Some(device) => (device.context.clone(), device.adapter.adapter_id.clone()),
            None => {
                self.health
                    .record_adapter_failure(device_code, "device not onboarded", now);
                return Err(RuntimeError::DeviceNotOnboarded(device_code.to_string()));
            }
        };
        let plugin = match self.registry.resolve_by_adapter_id(&adapter_id) {
            Ok(plugin) => plugin,
            Err(err) => {
                self.health
                    .record_adapter_failure(device_code, err.to_string(), now);
                return Err(RuntimeError::Adapter(err));
            }
        };
        let events = match normalize_checked(plugin.as_ref(), &context, raw) {
            Ok(events) if events.is_empty() => {
                let err = AdapterError::ContractViolation("adapter returned no events".into());
                self.health
                    .record_adapter_failure(device_code, err.to_string(), now);
                return Err(RuntimeError::EventContract(err));
            }
            Ok(events) => events,
            Err(err) => {
                self.health
                    .record_adapter_failure(device_code, err.to_string(), now);
                return Err(RuntimeError::Adapter(err));
            }
        };
        // Validate strict allowlisting and replay/dedup before exposing events
        // to the durable queue. Keys are canonical so a vendor retry produces
        // the same keys across process restarts.
        let mut new_keys = Vec::with_capacity(events.len() * 2);
        for event in &events {
            validate_event(event, &context).map_err(RuntimeError::EventContract)?;
            let vendor_key = format!("vendor:{device_code}:{}", event.vendor_event_reference);
            let event_key = format!("event:{device_code}:{}", event.event_id);
            new_keys.push(vendor_key);
            new_keys.push(event_key);
        }
        for key in &new_keys {
            if let Err(err) = self.replay.check_and_record(key, now) {
                self.health
                    .record_adapter_failure(device_code, format!("replay: {err}"), now);
                return Err(RuntimeError::Replay(err));
            }
        }
        self.health.record_success(device_code, now);
        Ok(events)
    }

    /// Decode a protocol frame and normalize it. Decoder failures are recorded
    /// as transport failures for that device only.
    pub fn ingest_frame(
        &mut self,
        device_code: &str,
        frame: InboundWireFrame,
        decoder: &dyn ProtocolDecoder,
    ) -> Result<Vec<BiometricEvent>, RuntimeError> {
        let raw = match decoder.decode(frame) {
            Ok(raw) => raw,
            Err(err) => {
                self.health
                    .record_transport_failure(device_code, err.to_string(), Utc::now());
                return Err(RuntimeError::Protocol(err));
            }
        };
        let events = self.ingest_observation(device_code, &raw)?;
        self.health
            .record_transport_success(device_code, Utc::now());
        Ok(events)
    }

    pub fn record_transport_failure(&mut self, device_code: &str, error: impl Into<String>) {
        self.health
            .record_transport_failure(device_code, error, Utc::now());
    }

    pub fn record_transport_success(&mut self, device_code: &str) {
        self.health
            .record_transport_success(device_code, Utc::now());
    }

    pub fn set_queue_depth(&mut self, device_code: &str, queue_depth: usize) {
        self.health
            .set_queue_depth(device_code, queue_depth, Utc::now());
    }

    pub fn health_snapshot(&self, device_code: &str) -> DeviceHealthSnapshot {
        self.health.snapshot(device_code, Utc::now())
    }

    pub fn health_snapshot_at(
        &self,
        device_code: &str,
        now: DateTime<Utc>,
    ) -> DeviceHealthSnapshot {
        self.health.snapshot(device_code, now)
    }

    /// Build a `BiometricAdapter` for the existing `Gateway` loop. The
    /// existing gateway/queue/transport paths remain unchanged.
    pub fn adapter_for(&self, device_code: &str) -> Result<UbdaDeviceAdapter, RuntimeError> {
        let device = self
            .devices
            .get(device_code)
            .ok_or_else(|| RuntimeError::DeviceNotOnboarded(device_code.to_string()))?;
        let plugin = self
            .registry
            .resolve_by_adapter_id(&device.adapter.adapter_id)?;
        Ok(UbdaDeviceAdapter::new(device.context.clone(), plugin))
    }
}

/// `BiometricAdapter` bridge so UBDA adapters can be driven by the existing
/// gateway loop, durable queue and signed transport without core changes.
pub struct UbdaDeviceAdapter {
    context: NormalizationContext,
    plugin: Arc<dyn AdapterPlugin>,
    pending: VecDeque<BiometricEvent>,
}

impl UbdaDeviceAdapter {
    pub fn new(context: NormalizationContext, plugin: Arc<dyn AdapterPlugin>) -> Self {
        Self {
            context,
            plugin,
            pending: VecDeque::new(),
        }
    }

    pub fn adapter_id(&self) -> &str {
        &self.context.adapter_id
    }

    pub fn ingest_observation(&mut self, raw: &RawObservation) -> Result<usize, AdapterError> {
        let events = normalize_checked(self.plugin.as_ref(), &self.context, raw)?;
        let count = events.len();
        for event in events {
            self.pending.push_back(event);
        }
        Ok(count)
    }

    pub fn pending_len(&self) -> usize {
        self.pending.len()
    }
}

impl BiometricAdapter for UbdaDeviceAdapter {
    fn name(&self) -> &str {
        &self.context.adapter_id
    }

    fn poll(&mut self, _now: DateTime<Utc>) -> Vec<BiometricEvent> {
        self.pending.drain(..).collect()
    }
}
