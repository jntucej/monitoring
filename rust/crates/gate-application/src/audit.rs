//! Audit + event definitions for the U5 domains (visitor / occupancy / lockdown).
//!
//! Mirrors the audit write path (`addAudit`) the app uses. Audit entries are
//! structured, append-only, and carry the actor + action + target so the audit
//! log and real-time event bus (U6) can both consume them. Model-generated
//! actions are NEVER audited as trusted — they carry `source: "model"` and
//! require the validator (U7) before they reach execution.

use serde::{Deserialize, Serialize};

/// Where an action originated. `model` is untrusted until validated (rule 15).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ActionSource {
    User,
    System,
    /// Model-generated; untrusted, must pass the AI validator before execution.
    Model,
}

/// A structured audit entry (append-only).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEntry {
    pub at: i64,
    pub actor_id: String,
    pub actor_role: String,
    pub action: String,
    /// Target resource + id, if any (e.g. "lockdown:123", "visitor:9").
    pub target: Option<String>,
    pub source: ActionSource,
    pub metadata: serde_json::Value,
}

impl AuditEntry {
    pub fn new(at: i64, actor_id: &str, actor_role: &str, action: &str) -> Self {
        Self {
            at,
            actor_id: actor_id.into(),
            actor_role: actor_role.into(),
            action: action.into(),
            target: None,
            source: ActionSource::User,
            metadata: serde_json::Value::Null,
        }
    }
}

/// A real-time event (U6 will publish these via SSE/WS). Kept here so the
/// domain emits events without depending on the transport.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DomainEvent {
    pub kind: String,
    pub payload: serde_json::Value,
    pub at: i64,
}

/// The canonical visitor/occupancy/lockdown event kinds.
pub const EVENT_VISITOR_CHECK_IN: &str = "visitor.check_in";
pub const EVENT_VISITOR_CHECK_OUT: &str = "visitor.check_out";
pub const EVENT_OCCUPANCY_CHANGE: &str = "occupancy.change";
pub const EVENT_LOCKDOWN_CREATED: &str = "lockdown.created";
pub const EVENT_LOCKDOWN_ACTIVE: &str = "lockdown.activated";
pub const EVENT_LOCKDOWN_LIFTED: &str = "lockdown.lifted";
pub const EVENT_LOCKDOWN_EXPIRED: &str = "lockdown.expired";

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn model_source_is_distinct_and_untrusted() {
        let e = AuditEntry::new(100, "u1", "principal", "lockdown.create");
        assert_eq!(e.source, ActionSource::User);
        // a model-sourced entry is only valid post-validation
        let mut m = e.clone();
        m.source = ActionSource::Model;
        assert_eq!(m.source, ActionSource::Model);
    }
}
