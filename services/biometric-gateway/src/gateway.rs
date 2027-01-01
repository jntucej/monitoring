use std::sync::Arc;
use std::time::Instant;

use chrono::{DateTime, Utc};
use serde_json::Map;

use crate::adapter::BiometricAdapter;
use crate::model::{BiometricEvent, CommandAck, HealthSnapshot, Heartbeat, PendingCommand};
use crate::queue::{DeliveryOutcome, DurableQueue};
use crate::transport::BackendTransport;

/// Hardware-free controller boundary. The default implementation only
/// acknowledges receipt of a command; it never reports physical proof that a
/// barrier opened.
pub trait ControllerBridge: Send + Sync {
    fn acknowledge(&self, command: &PendingCommand) -> (String, Option<String>);
}

#[derive(Debug, Default)]
pub struct SimulatedControllerBridge;

impl ControllerBridge for SimulatedControllerBridge {
    fn acknowledge(&self, _command: &PendingCommand) -> (String, Option<String>) {
        ("ACKNOWLEDGED".to_string(), None)
    }
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct GatewayStatus {
    pub device_code: String,
    pub adapter: String,
    pub queue_depth: usize,
    pub last_success_at: Option<DateTime<Utc>>,
    pub last_error: Option<String>,
    pub last_flush_delivered: usize,
    pub last_flush_rejected: Vec<String>,
    pub uptime_seconds: u64,
}

pub struct Gateway {
    pub device_code: String,
    pub adapter: Box<dyn BiometricAdapter>,
    pub queue: DurableQueue,
    pub transport: Arc<dyn BackendTransport>,
    pub controller: Arc<dyn ControllerBridge>,
    started_at: Instant,
    last_success_at: Option<DateTime<Utc>>,
    last_error: Option<String>,
    last_flush_delivered: usize,
    last_flush_rejected: Vec<String>,
}

impl Gateway {
    pub fn new(
        device_code: impl Into<String>,
        adapter: Box<dyn BiometricAdapter>,
        queue: DurableQueue,
        transport: Arc<dyn BackendTransport>,
        controller: Arc<dyn ControllerBridge>,
    ) -> Self {
        Self {
            device_code: device_code.into(),
            adapter,
            queue,
            transport,
            controller,
            started_at: Instant::now(),
            last_success_at: None,
            last_error: None,
            last_flush_delivered: 0,
            last_flush_rejected: Vec::new(),
        }
    }

    /// Pull observations from the adapter into the durable queue.
    pub fn collect_adapter_events(&mut self) -> std::io::Result<usize> {
        let events = self.adapter.poll(Utc::now());
        let mut added = 0usize;
        for event in events {
            if self.queue.enqueue(event)? {
                added += 1;
            }
        }
        Ok(added)
    }

    pub fn enqueue_event(&mut self, event: BiometricEvent) -> std::io::Result<bool> {
        self.queue.enqueue(event)
    }

    /// Deliver queued events. On an offline backend the head stays queued and
    /// `last_error` records the failure for the next heartbeat.
    pub async fn flush_queue(&mut self, max_deliveries: usize) -> Result<usize, String> {
        let transport = Arc::clone(&self.transport);
        let result = self
            .queue
            .flush(max_deliveries, |event| {
                let transport = Arc::clone(&transport);
                let event = event.clone();
                async move {
                    match transport.send_event(&event).await {
                        Ok(outcome) => Ok(outcome),
                        Err(err) => Err(err.to_string()),
                    }
                }
            })
            .await;
        match result {
            Ok((delivered, rejected)) => {
                self.last_flush_delivered = delivered;
                self.last_flush_rejected = rejected.clone();
                if delivered > 0 {
                    self.last_success_at = Some(Utc::now());
                }
                if !rejected.is_empty() {
                    self.last_error = Some(format!("rejected events: {}", rejected.join("; ")));
                } else {
                    self.last_error = None;
                }
                Ok(delivered)
            }
            Err(err) => {
                let message = err.to_string();
                self.last_error = Some(message.clone());
                Err(message)
            }
        }
    }

    /// Poll backend commands and acknowledge each through the controller
    /// bridge. Acknowledgement means the gateway received the command — it is
    /// not hardware proof that the barrier opened.
    pub async fn process_commands(&mut self) -> Result<usize, String> {
        let commands = self
            .transport
            .poll_commands()
            .await
            .map_err(|e| e.to_string())?;
        let mut processed = 0usize;
        for command in commands {
            let (status, error_code) = self.controller.acknowledge(&command);
            let ack = CommandAck {
                command_id: command.id.clone(),
                status,
                occurred_at: Some(Utc::now()),
                error_code,
                error_message: None,
                metrics: None,
            };
            self.transport
                .ack_command(&ack)
                .await
                .map_err(|e| e.to_string())?;
            processed += 1;
        }
        if processed > 0 {
            self.last_success_at = Some(Utc::now());
        }
        Ok(processed)
    }

    pub fn health_snapshot(&self) -> HealthSnapshot {
        let queue_depth = self.queue.len();
        let status = if self.last_error.is_some() {
            "DEGRADED".to_string()
        } else if queue_depth > 0 {
            "DEGRADED".to_string()
        } else {
            "ONLINE".to_string()
        };
        HealthSnapshot {
            status,
            device_code: self.device_code.clone(),
            queue_depth,
            uptime_seconds: self.started_at.elapsed().as_secs(),
            last_success_at: self.last_success_at,
            last_error: self.last_error.clone(),
        }
    }

    pub fn status(&self) -> GatewayStatus {
        GatewayStatus {
            device_code: self.device_code.clone(),
            adapter: self.adapter.name().to_string(),
            queue_depth: self.queue.len(),
            last_success_at: self.last_success_at,
            last_error: self.last_error.clone(),
            last_flush_delivered: self.last_flush_delivered,
            last_flush_rejected: self.last_flush_rejected.clone(),
            uptime_seconds: self.started_at.elapsed().as_secs(),
        }
    }

    pub fn build_heartbeat(&self) -> Heartbeat {
        let status = if self.last_error.is_some() || !self.queue.is_empty() {
            "DEGRADED"
        } else {
            "ONLINE"
        };
        let mut metrics = Map::new();
        metrics.insert(
            "last_flush_delivered".into(),
            serde_json::Value::from(self.last_flush_delivered as u64),
        );
        metrics.insert(
            "queue_depth".into(),
            serde_json::Value::from(self.queue.len() as u64),
        );
        Heartbeat {
            reported_at: Utc::now(),
            status: status.to_string(),
            latency_ms: None,
            uptime_seconds: Some(self.started_at.elapsed().as_secs()),
            queue_depth: Some(self.queue.len() as u64),
            firmware_version: Some(env!("CARGO_PKG_VERSION").to_string()),
            metrics: Some(metrics),
            message: self.last_error.clone(),
        }
    }

    pub async fn send_heartbeat(&self) -> Result<(), String> {
        let heartbeat = self.build_heartbeat();
        self.transport
            .send_heartbeat(&heartbeat)
            .await
            .map_err(|e| e.to_string())
    }

    pub fn mode_events_from_adapter(&mut self) -> std::io::Result<usize> {
        self.collect_adapter_events()
    }
}

pub fn default_delivery_outcome(status_code: u16, duplicate: bool) -> DeliveryOutcome {
    if duplicate {
        return DeliveryOutcome::Duplicate;
    }
    match status_code {
        200..=299 => DeliveryOutcome::Accepted,
        400..=499 => DeliveryOutcome::Rejected(format!("HTTP {status_code}")),
        _ => DeliveryOutcome::Rejected(format!("HTTP {status_code}")),
    }
}
