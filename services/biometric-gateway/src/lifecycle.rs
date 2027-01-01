use std::collections::BTreeMap;

use crate::core::event_contract::AdapterDescriptor;

/// Adapter operational states. The state machine distinguishes the
/// initialization phases (`Initializing`, `Connecting`) from runtime states
/// (`Online`, `Degraded`, `Offline`, `Maintenance`, `Error`). A failing
/// adapter transitions to `Degraded` or `Offline` without crashing the
/// gateway; `Maintenance` is explicit operator state.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, serde::Serialize, serde::Deserialize,
)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AdapterLifecycleState {
    Initializing,
    Connecting,
    Online,
    Degraded,
    Offline,
    Maintenance,
    Error,
}

impl AdapterLifecycleState {
    pub fn as_str(self) -> &'static str {
        match self {
            AdapterLifecycleState::Initializing => "INITIALIZING",
            AdapterLifecycleState::Connecting => "CONNECTING",
            AdapterLifecycleState::Online => "ONLINE",
            AdapterLifecycleState::Degraded => "DEGRADED",
            AdapterLifecycleState::Offline => "OFFLINE",
            AdapterLifecycleState::Maintenance => "MAINTENANCE",
            AdapterLifecycleState::Error => "ERROR",
        }
    }

    /// Whether the adapter may ingest events in this state.
    pub fn accepts_events(self) -> bool {
        matches!(
            self,
            AdapterLifecycleState::Online | AdapterLifecycleState::Degraded
        )
    }

    pub fn all() -> [AdapterLifecycleState; 7] {
        [
            AdapterLifecycleState::Initializing,
            AdapterLifecycleState::Connecting,
            AdapterLifecycleState::Online,
            AdapterLifecycleState::Degraded,
            AdapterLifecycleState::Offline,
            AdapterLifecycleState::Maintenance,
            AdapterLifecycleState::Error,
        ]
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AdapterRegistration {
    pub descriptor: AdapterDescriptor,
    pub state: AdapterLifecycleState,
}

#[derive(Debug, thiserror::Error, Clone, PartialEq, Eq)]
pub enum LifecycleError {
    #[error("adapter '{0}' is already registered in a non-terminal state")]
    AlreadyRegistered(String),
    #[error("adapter '{0}' is not registered")]
    UnknownAdapter(String),
    #[error("invalid lifecycle transition for '{adapter_id}': {from:?} -> {to:?}")]
    InvalidTransition {
        adapter_id: String,
        from: AdapterLifecycleState,
        to: AdapterLifecycleState,
    },
}

/// Explicit vendor plugin lifecycle. Registering a descriptor here is metadata
/// management; actual normalization behavior lives in `AdapterRegistry` and
/// the `AdapterPlugin` implementation.
///
/// Allowed transitions:
///   Initializing -> Connecting -> Online
///   Online -> Degraded | Maintenance | Error
///   Degraded -> Online | Maintenance | Offline
///   Maintenance -> Online | Offline
///   Error -> Initializing | Offline
///   Offline -> Initializing | Maintenance
#[derive(Debug, Default, Clone)]
pub struct AdapterLifecycle {
    entries: BTreeMap<String, AdapterRegistration>,
}

impl AdapterLifecycle {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn register(&mut self, descriptor: AdapterDescriptor) -> Result<(), LifecycleError> {
        if let Some(existing) = self.entries.get(&descriptor.adapter_id) {
            if !matches!(
                existing.state,
                AdapterLifecycleState::Offline | AdapterLifecycleState::Error
            ) {
                return Err(LifecycleError::AlreadyRegistered(descriptor.adapter_id));
            }
        }
        self.entries.insert(
            descriptor.adapter_id.clone(),
            AdapterRegistration {
                descriptor,
                state: AdapterLifecycleState::Initializing,
            },
        );
        Ok(())
    }

    pub fn transition(
        &mut self,
        adapter_id: &str,
        to: AdapterLifecycleState,
    ) -> Result<(), LifecycleError> {
        let entry = self
            .entries
            .get_mut(adapter_id)
            .ok_or_else(|| LifecycleError::UnknownAdapter(adapter_id.to_string()))?;
        let allowed = allowed_transitions(entry.state);
        if !allowed.contains(&to) {
            return Err(LifecycleError::InvalidTransition {
                adapter_id: adapter_id.to_string(),
                from: entry.state,
                to,
            });
        }
        entry.state = to;
        Ok(())
    }

    pub fn state(&self, adapter_id: &str) -> Option<AdapterLifecycleState> {
        self.entries.get(adapter_id).map(|entry| entry.state)
    }

    pub fn accepts_events(&self, adapter_id: &str) -> bool {
        matches!(self.state(adapter_id), Some(state) if state.accepts_events())
    }

    pub fn list(&self) -> Vec<AdapterRegistration> {
        self.entries.values().cloned().collect()
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }
}

fn allowed_transitions(from: AdapterLifecycleState) -> &'static [AdapterLifecycleState] {
    use AdapterLifecycleState::*;
    // Index = from, value = allowed targets (in order of preference).
    match from {
        Initializing => &[Connecting, Error],
        Connecting => &[Online, Error],
        Online => &[Degraded, Maintenance, Error],
        Degraded => &[Online, Maintenance, Offline],
        Offline => &[Initializing, Maintenance],
        Maintenance => &[Online, Offline, Error],
        Error => &[Initializing, Offline],
    }
}
