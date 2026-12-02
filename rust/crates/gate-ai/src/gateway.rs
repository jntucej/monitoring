//! The AI gateway chain: context -> policy -> propose -> validate -> authorize
//! -> execute -> audit. This is the authoritative path a model proposal takes.
//! Model output never reaches execution unvalidated (rule 15).

use gate_rbac::decision::Decision;

use crate::{parse_action, ActionKind, ModelClient, StructuredAction};

/// The context builder input: a compact, task-scoped prompt context. Rust
/// builds it; the model never invents it.
#[derive(Debug, Clone)]
pub struct Context {
    pub task: String,
    pub actor_id: String,
    pub actor_role: String,
}

/// Policy gate: is this action even allowed for this role? Mirrors the RBAC
/// engine's "may I propose this action class?" check.
pub fn policy_allows(role: &str, action: &StructuredAction) -> bool {
    match &action {
        // Query: any authenticated role.
        ActionKind::Query { .. } => true,
        // Notify: privileged only.
        ActionKind::Notify { .. } => matches!(role, "admin" | "sysadmin" | "principal"),
        // CreateLockdown: only the lockdown authorities (principal/warden/vice-principal).
        ActionKind::CreateLockdown { .. } => {
            matches!(role, "principal" | "vice_principal" | "warden")
        }
    }
}

/// The result of running a proposal through the full chain.
#[derive(Debug, Clone, PartialEq)]
pub enum GateOutcome {
    /// The action was authorized + executed.
    Executed { audit: AuditRecord },
    /// The model output was malformed / not a valid action.
    InvalidModelOutput,
    /// The model's action is not allowed for the actor's role.
    Unauthorized { action: String },
    /// The role is not active.
    Inactive,
}

/// A minimal audit record for the gateway (the application layer enriches it).
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, PartialEq)]
pub struct AuditRecord {
    pub actor_id: String,
    pub actor_role: String,
    pub action: String,
    pub executed: bool,
    pub source: &'static str, // "model" — always flagged untrusted-origin
}

/// Run a model proposal through the full chain against an RBAC decision for the
/// actor's base authorization. The `authorize` closure is the app/RBAC seam
/// (keeps this crate free of the concrete RBAC source).
pub async fn run(
    client: &dyn ModelClient,
    ctx: &Context,
    authorize: impl Fn(&StructuredAction) -> Decision,
) -> GateOutcome {
    // 1. Context builder is implicit (ctx is already built by Rust).
    // 2. Propose.
    let raw = match client.propose(&ctx.task).await {
        Ok(v) => v,
        Err(_) => return GateOutcome::InvalidModelOutput,
    };
    // 3. Validate the structured action.
    let action = match parse_action(&raw) {
        Ok(a) => a,
        Err(_) => return GateOutcome::InvalidModelOutput,
    };
    // 4. Policy: is this action class even allowed for the role?
    if !policy_allows(&ctx.actor_role, &action) {
        return GateOutcome::Unauthorized {
            action: action.kind_name().to_string(),
        };
    }
    // 5. Authorize (RBAC engine / resource scope).
    if authorize(&action) != Decision::Allow {
        return GateOutcome::Unauthorized {
            action: action.kind_name().to_string(),
        };
    }
    // 6. Execute (here: the action is "executed" by returning; real executors
    //    are wired per-domain in the application layer). Audit.
    let audit = AuditRecord {
        actor_id: ctx.actor_id.clone(),
        actor_role: ctx.actor_role.clone(),
        action: action.kind_name().to_string(),
        executed: true,
        source: "model",
    };
    GateOutcome::Executed { audit }
}

/// A stub model client for tests / offline development.
pub struct StubClient {
    pub response: serde_json::Value,
}

impl ModelClient for StubClient {
    fn propose<'a>(
        &'a self,
        _context: &str,
    ) -> std::pin::Pin<
        Box<dyn std::future::Future<Output = Result<serde_json::Value, String>> + Send + 'a>,
    > {
        let r = self.response.clone();
        Box::pin(async move { Ok(r) })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use gate_rbac::decision::Decision;

    fn ctx(role: &str) -> Context {
        Context {
            task: "t".into(),
            actor_id: "u1".into(),
            actor_role: role.into(),
        }
    }

    fn allow_all() -> impl Fn(&StructuredAction) -> Decision {
        |_a| Decision::Allow
    }

    #[tokio::test]
    async fn valid_query_executes() {
        let c = StubClient {
            response: serde_json::json!({"action":"query","query":"occupancy"}),
        };
        let out = run(&c, &ctx("operator"), allow_all()).await;
        assert!(matches!(out, GateOutcome::Executed { .. }));
    }

    #[tokio::test]
    async fn operator_cannot_propose_lockdown() {
        let c = StubClient {
            response: serde_json::json!({"action":"create_lockdown","scope_type":"campus","direction":"BOTH","public_message":"x"}),
        };
        let out = run(&c, &ctx("operator"), allow_all()).await;
        assert_eq!(
            out,
            GateOutcome::Unauthorized {
                action: "create_lockdown".into()
            }
        );
    }

    #[tokio::test]
    async fn principal_can_propose_lockdown() {
        let c = StubClient {
            response: serde_json::json!({"action":"create_lockdown","scope_type":"campus","direction":"BOTH","public_message":"x"}),
        };
        let out = run(&c, &ctx("principal"), allow_all()).await;
        assert!(matches!(out, GateOutcome::Executed { .. }));
    }

    #[tokio::test]
    async fn unknown_action_is_invalid() {
        let c = StubClient {
            response: serde_json::json!({"action":"rm_rf","args":"all"}),
        };
        let out = run(&c, &ctx("sysadmin"), allow_all()).await;
        assert_eq!(out, GateOutcome::InvalidModelOutput);
    }

    #[tokio::test]
    async fn rbac_can_still_veto_even_allowed_class() {
        // sysadmin proposes notify, but the RBAC seam vetoes it.
        let c = StubClient {
            response: serde_json::json!({"action":"notify","target_role":"all","message":"hi"}),
        };
        let out = run(&c, &ctx("sysadmin"), |_a| Decision::DenyPermission).await;
        assert_eq!(
            out,
            GateOutcome::Unauthorized {
                action: "notify".into()
            }
        );
    }
}
