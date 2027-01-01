use std::collections::BTreeMap;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum HealthStatus {
    Online,
    Degraded,
    Offline,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DeviceHealthSnapshot {
    pub device_code: String,
    pub status: HealthStatus,
    pub queue_depth: usize,
    pub consecutive_failures: u32,
    pub adapter_failures: u32,
    pub transport_failures: u32,
    pub last_success_at: Option<DateTime<Utc>>,
    pub last_error: Option<String>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Clone)]
struct DeviceHealthState {
    queue_depth: usize,
    consecutive_failures: u32,
    adapter_failures: u32,
    transport_failures: u32,
    last_success_at: Option<DateTime<Utc>>,
    last_error: Option<String>,
    updated_at: DateTime<Utc>,
}

/// Per-device health state machine. An adapter failure degrades only that
/// device and does not stop other devices or drop queued events; repeated
/// failures move the device to OFFLINE while the durable queue preserves
/// events for recovery.
#[derive(Debug, Clone)]
pub struct HealthMonitor {
    offline_after: u32,
    devices: BTreeMap<String, DeviceHealthState>,
}

impl HealthMonitor {
    pub fn new(offline_after: u32) -> Self {
        Self {
            offline_after: offline_after.max(1),
            devices: BTreeMap::new(),
        }
    }

    pub fn default_monitor() -> Self {
        Self::new(3)
    }

    fn entry(&mut self, device_code: &str, now: DateTime<Utc>) -> &mut DeviceHealthState {
        self.devices
            .entry(device_code.to_string())
            .or_insert_with(|| DeviceHealthState {
                queue_depth: 0,
                consecutive_failures: 0,
                adapter_failures: 0,
                transport_failures: 0,
                last_success_at: None,
                last_error: None,
                updated_at: now,
            })
    }

    pub fn record_success(&mut self, device_code: &str, now: DateTime<Utc>) {
        let entry = self.entry(device_code, now);
        entry.consecutive_failures = 0;
        entry.last_error = None;
        entry.last_success_at = Some(now);
        entry.updated_at = now;
    }

    pub fn record_adapter_failure(
        &mut self,
        device_code: &str,
        error: impl Into<String>,
        now: DateTime<Utc>,
    ) {
        let entry = self.entry(device_code, now);
        entry.consecutive_failures = entry.consecutive_failures.saturating_add(1);
        entry.adapter_failures = entry.adapter_failures.saturating_add(1);
        entry.last_error = Some(error.into());
        entry.updated_at = now;
    }

    pub fn record_transport_failure(
        &mut self,
        device_code: &str,
        error: impl Into<String>,
        now: DateTime<Utc>,
    ) {
        let entry = self.entry(device_code, now);
        entry.consecutive_failures = entry.consecutive_failures.saturating_add(1);
        entry.transport_failures = entry.transport_failures.saturating_add(1);
        entry.last_error = Some(error.into());
        entry.updated_at = now;
    }

    pub fn record_transport_success(&mut self, device_code: &str, now: DateTime<Utc>) {
        let entry = self.entry(device_code, now);
        entry.consecutive_failures = 0;
        entry.last_error = None;
        entry.last_success_at = Some(now);
        entry.updated_at = now;
    }

    pub fn set_queue_depth(&mut self, device_code: &str, queue_depth: usize, now: DateTime<Utc>) {
        let entry = self.entry(device_code, now);
        entry.queue_depth = queue_depth;
        entry.updated_at = now;
    }

    pub fn snapshot(&self, device_code: &str, now: DateTime<Utc>) -> DeviceHealthSnapshot {
        match self.devices.get(device_code) {
            Some(entry) => {
                let status = if entry.consecutive_failures >= self.offline_after {
                    HealthStatus::Offline
                } else if entry.consecutive_failures > 0 || entry.queue_depth > 0 {
                    HealthStatus::Degraded
                } else {
                    HealthStatus::Online
                };
                DeviceHealthSnapshot {
                    device_code: device_code.to_string(),
                    status,
                    queue_depth: entry.queue_depth,
                    consecutive_failures: entry.consecutive_failures,
                    adapter_failures: entry.adapter_failures,
                    transport_failures: entry.transport_failures,
                    last_success_at: entry.last_success_at,
                    last_error: entry.last_error.clone(),
                    updated_at: entry.updated_at,
                }
            }
            None => DeviceHealthSnapshot {
                device_code: device_code.to_string(),
                status: HealthStatus::Offline,
                queue_depth: 0,
                consecutive_failures: 0,
                adapter_failures: 0,
                transport_failures: 0,
                last_success_at: None,
                last_error: Some("device has not reported health".into()),
                updated_at: now,
            },
        }
    }

    pub fn snapshot_at_now(&self, device_code: &str) -> DeviceHealthSnapshot {
        self.snapshot(device_code, Utc::now())
    }

    pub fn tracked_devices(&self) -> usize {
        self.devices.len()
    }
}

impl Default for HealthMonitor {
    fn default() -> Self {
        Self::default_monitor()
    }
}
