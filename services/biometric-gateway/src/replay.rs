use std::collections::BTreeMap;

use chrono::{DateTime, Duration, Utc};

/// Bounded, time-windowed replay/deduplication guard. Keys are opaque
/// (nonces or canonical event references); entries expire after `ttl_seconds`.
#[derive(Debug, Clone)]
pub struct ReplayGuard {
    ttl_seconds: i64,
    max_entries: usize,
    seen: BTreeMap<String, DateTime<Utc>>,
}

#[derive(Debug, thiserror::Error, Clone, PartialEq, Eq)]
pub enum ReplayError {
    #[error("replay detected for key within the protection window")]
    ReplayDetected,
    #[error("replay key is empty or exceeds 256 chars")]
    InvalidKey,
    #[error("replay guard capacity exceeded")]
    CapacityExceeded,
}

impl ReplayGuard {
    pub fn new(ttl_seconds: i64, max_entries: usize) -> Self {
        Self {
            ttl_seconds: ttl_seconds.max(1),
            max_entries: max_entries.max(1),
            seen: BTreeMap::new(),
        }
    }

    /// Default: five minute window, bounded to 100k keys.
    pub fn default_guard() -> Self {
        Self::new(300, 100_000)
    }

    fn prune(&mut self, now: DateTime<Utc>) {
        let cutoff = now - Duration::seconds(self.ttl_seconds);
        self.seen.retain(|_, first_seen| *first_seen > cutoff);
    }

    pub fn check_and_record(&mut self, key: &str, now: DateTime<Utc>) -> Result<(), ReplayError> {
        if key.trim().is_empty() || key.len() > 256 {
            return Err(ReplayError::InvalidKey);
        }
        self.prune(now);
        if self.seen.contains_key(key) {
            return Err(ReplayError::ReplayDetected);
        }
        if self.seen.len() >= self.max_entries {
            return Err(ReplayError::CapacityExceeded);
        }
        self.seen.insert(key.to_string(), now);
        Ok(())
    }

    pub fn len(&self) -> usize {
        self.seen.len()
    }

    pub fn is_empty(&self) -> bool {
        self.seen.is_empty()
    }
}
