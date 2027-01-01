use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::model::BiometricEvent;

/// A single event waiting for durable delivery to the CEJOS backend.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct QueuedEvent {
    pub event: BiometricEvent,
    pub attempts: u32,
    pub first_queued_at: DateTime<Utc>,
    pub last_attempt_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum DeliveryOutcome {
    Accepted,
    Duplicate,
    /// The backend permanently rejected the event (e.g. validation failure).
    /// Acking it avoids a permanently wedged queue; the rejection is surfaced
    /// to the caller so it can be logged/metriced.
    Rejected(String),
}

#[derive(Debug, thiserror::Error)]
pub enum QueueFlushError {
    #[error("transport error: {0}")]
    Transport(String),
    #[error("queue persistence error: {0}")]
    Persistence(#[from] io::Error),
}

/// File-backed FIFO outbox.
///
/// The whole queue is persisted atomically (write temp file + rename) after
/// every mutation, so a crash/restart neither loses queued observations nor
/// reorders them. Delivery is at-least-once: the backend's idempotency keys
/// (`event_id` and `(device_id, vendor_event_reference)`) collapse duplicates.
#[derive(Debug)]
pub struct DurableQueue {
    path: PathBuf,
    items: Vec<QueuedEvent>,
}

impl DurableQueue {
    pub fn open(path: impl AsRef<Path>) -> io::Result<Self> {
        let path = path.as_ref().to_path_buf();
        let items = if path.exists() {
            let raw = fs::read_to_string(&path)?;
            if raw.trim().is_empty() {
                Vec::new()
            } else {
                serde_json::from_str::<Vec<QueuedEvent>>(&raw)
                    .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?
            }
        } else {
            Vec::new()
        };
        Ok(Self { path, items })
    }

    pub fn in_memory(path: impl Into<PathBuf>) -> Self {
        Self {
            path: path.into(),
            items: Vec::new(),
        }
    }

    pub fn len(&self) -> usize {
        self.items.len()
    }

    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    pub fn items(&self) -> &[QueuedEvent] {
        &self.items
    }

    fn persist(&self) -> io::Result<()> {
        if let Some(parent) = self.path.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent)?;
            }
        }
        let tmp = self.path.with_extension("json.tmp");
        let json = serde_json::to_string_pretty(&self.items)
            .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
        fs::write(&tmp, json)?;
        fs::rename(&tmp, &self.path)?;
        Ok(())
    }

    /// Enqueue an event unless the same `event_id` or `vendor_event_reference`
    /// is already pending. Returns true when inserted.
    pub fn enqueue(&mut self, event: BiometricEvent) -> io::Result<bool> {
        let duplicate = self.items.iter().any(|item| {
            item.event.event_id == event.event_id
                || item.event.vendor_event_reference == event.vendor_event_reference
        });
        if duplicate {
            return Ok(false);
        }
        self.items.push(QueuedEvent {
            event,
            attempts: 0,
            first_queued_at: Utc::now(),
            last_attempt_at: None,
        });
        self.persist()?;
        Ok(true)
    }

    /// Flush FIFO. Network/5xx failures leave the head queued for retry; a
    /// success, duplicate or permanent rejection acknowledges and removes it.
    /// A rejected item is reported in the returned vector.
    pub async fn flush<F, Fut>(
        &mut self,
        max_deliveries: usize,
        mut send: F,
    ) -> Result<(usize, Vec<String>), QueueFlushError>
    where
        F: FnMut(&BiometricEvent) -> Fut,
        Fut: std::future::Future<Output = Result<DeliveryOutcome, String>>,
    {
        let mut delivered = 0usize;
        let mut rejected = Vec::new();
        while !self.items.is_empty() && delivered < max_deliveries {
            let event = self.items[0].event.clone();
            self.items[0].attempts = self.items[0].attempts.saturating_add(1);
            self.items[0].last_attempt_at = Some(Utc::now());
            self.persist()?;

            match send(&event).await {
                Ok(DeliveryOutcome::Accepted) | Ok(DeliveryOutcome::Duplicate) => {
                    self.items.remove(0);
                    self.persist()?;
                    delivered += 1;
                }
                Ok(DeliveryOutcome::Rejected(reason)) => {
                    rejected.push(format!("{}: {}", event.event_id, reason));
                    self.items.remove(0);
                    self.persist()?;
                    delivered += 1;
                }
                Err(err) => {
                    // Keep the head; surface the last error to the caller.
                    return Err(QueueFlushError::Transport(err));
                }
            }
        }
        Ok((delivered, rejected))
    }
}
