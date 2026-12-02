//! `gate-ai` — the AI orchestration boundary (rule 15).
//!
//! Rust OWNS: model selection, policy, context construction, task routing,
//! structured-action validation, authorization, quotas, timeouts, auditing.
//! Mojo/MAX (or any runtime) provides *compute only*. The model's output is
//! ALWAYS untrusted: it is parsed into a typed structured action, validated,
//! authorized by `gate-rbac`, and only then executed. No arbitrary command
//! from the model is ever run.
//!
//! Offline-testable: the `ModelClient` trait is abstract, so a stub client
//! drives the whole chain in tests without a real model.

pub mod gateway;

use serde::{Deserialize, Serialize};

/// The closed set of actions the model is allowed to propose. Anything else
/// is rejected (fail-closed). This is the ONLY surface the model can influence.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "action")]
pub enum ActionKind {
    #[serde(rename = "query")]
    Query { query: String },
    #[serde(rename = "create_lockdown")]
    CreateLockdown {
        scope_type: String,
        direction: String,
        public_message: String,
    },
    #[serde(rename = "notify")]
    Notify {
        target_role: String,
        message: String,
    },
}

impl ActionKind {
    pub fn kind_name(&self) -> &str {
        match self {
            ActionKind::Query { .. } => "query",
            ActionKind::CreateLockdown { .. } => "create_lockdown",
            ActionKind::Notify { .. } => "notify",
        }
    }
}

/// A structured action = the typed action itself.
pub type StructuredAction = ActionKind;

/// An abstract model client (Mojo/MAX, llama.cpp, OmniRoute, or a stub).
pub trait ModelClient: Send + Sync {
    /// Produce a structured action for a context. Returns raw model output as
    /// JSON; the caller parses + validates it via `parse_action`.
    fn propose<'a>(
        &'a self,
        context: &str,
    ) -> std::pin::Pin<
        Box<dyn std::future::Future<Output = Result<serde_json::Value, String>> + Send + 'a>,
    >;
}

/// Parse + validate raw model JSON into a `StructuredAction`. Unknown shapes
/// are rejected (the model can only propose the closed action set).
pub fn parse_action(raw: &serde_json::Value) -> Result<StructuredAction, String> {
    let v: StructuredAction =
        serde_json::from_value(raw.clone()).map_err(|e| format!("invalid action: {e}"))?;
    Ok(v)
}
