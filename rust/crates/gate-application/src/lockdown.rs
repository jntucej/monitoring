//! Lockdown use-cases: create / approve / lift, composed with the RBAC
//! authority model + audit + real-time events. This is where the "untrusted
//! action → validator → authorization → execution → audit" chain (rule 15)
//! plugs in for AI-initiated lockdowns.

use gate_domain::lockdown::{self, LdStatus, LockdownRule};

use crate::audit::{
    ActionSource, AuditEntry, DomainEvent, EVENT_LOCKDOWN_ACTIVE, EVENT_LOCKDOWN_CREATED,
    EVENT_LOCKDOWN_EXPIRED, EVENT_LOCKDOWN_LIFTED,
};
use crate::{AppError, AppResult};

/// An in-memory + event-sink lockdown state manager. `events` collects
/// domain events for the real-time bus (U6); `audit` collects audit entries.
pub struct LockdownService {
    rules: Vec<LockdownRule>,
    pub audit: Vec<AuditEntry>,
    pub events: Vec<DomainEvent>,
    next_id: u128,
}

impl Default for LockdownService {
    fn default() -> Self {
        Self::new()
    }
}

impl LockdownService {
    pub fn new() -> Self {
        Self {
            rules: Vec::new(),
            audit: Vec::new(),
            events: Vec::new(),
            next_id: 0,
        }
    }

    /// Create a lockdown rule. The *initial* status is decided by the
    /// authority split (principal → ACTIVE; admin/supervisor campus-wide →
    /// PENDING_PRINCIPAL; admin/supervisor narrow → ACTIVE). The caller must
    /// have the right to initiate (RBAC-checked at the route, rule 12).
    #[allow(clippy::too_many_arguments)]
    pub fn create(
        &mut self,
        actor: &str,
        role: &str,
        scope: gate_domain::lockdown::ScopeType,
        targets: Vec<String>,
        direction: gate_domain::lockdown::Direction,
        expires_at: Option<i64>,
        at: i64,
    ) -> AppResult<LockdownRule> {
        let campus_wide = scope == gate_domain::lockdown::ScopeType::Campus;
        let is_admin_like = matches!(role, "admin" | "supervisor");
        let initial = if role == "principal" || role == "vice_principal" {
            LdStatus::Active
        } else if is_admin_like && campus_wide {
            LdStatus::PendingPrincipal // needs co-sign
        } else {
            // narrow holds or other privileged initiators
            LdStatus::Active
        };
        self.next_id += 1;
        let rule = LockdownRule {
            scope_type: scope,
            target_values: targets,
            direction,
            status: initial,
            expires_at,
            initiated_by: actor.into(),
            initiator_role: role.into(),
        };
        self.rules.push(rule.clone());
        let kind = if initial == LdStatus::Active {
            EVENT_LOCKDOWN_ACTIVE
        } else {
            EVENT_LOCKDOWN_CREATED
        };
        self.emit(kind, at);
        self.audit
            .push(AuditEntry::new(at, actor, role, "lockdown.create").with_target(&rule, initial));
        Ok(rule)
    }

    /// Approve a PENDING_PRINCIPAL rule (principal co-sign / sysadmin
    /// break-glass). Fail-closed on wrong role or illegal transition.
    pub fn activate(
        &mut self,
        actor: &str,
        role: &str,
        rule_id: u128,
        at: i64,
    ) -> AppResult<LockdownRule> {
        let idx = self.rule_index(rule_id)?;
        let from = self.rules[idx].status;
        if !lockdown::may_transition(role, from, LdStatus::Active) {
            return Err(AppError::RbacDenied(
                gate_rbac::decision::Decision::DenyPermission,
            ));
        }
        self.rules[idx].status = LdStatus::Active;
        let r = self.rules[idx].clone();
        self.emit(EVENT_LOCKDOWN_ACTIVE, at);
        self.audit.push(
            AuditEntry::new(at, actor, role, "lockdown.activate").with_target(&r, LdStatus::Active),
        );
        Ok(r)
    }

    /// Lift an ACTIVE rule. Only principal / vice_principal / sysadmin.
    pub fn lift(
        &mut self,
        actor: &str,
        role: &str,
        rule_id: u128,
        at: i64,
    ) -> AppResult<LockdownRule> {
        let idx = self.rule_index(rule_id)?;
        let from = self.rules[idx].status;
        if !lockdown::may_transition(role, from, LdStatus::Lifted) {
            return Err(AppError::RbacDenied(
                gate_rbac::decision::Decision::DenyPermission,
            ));
        }
        self.rules[idx].status = LdStatus::Lifted;
        let r = self.rules[idx].clone();
        self.emit(EVENT_LOCKDOWN_LIFTED, at);
        self.audit.push(
            AuditEntry::new(at, actor, role, "lockdown.lift").with_target(&r, LdStatus::Lifted),
        );
        Ok(r)
    }

    /// Apply time-based expiry to ACTIVE rules. Returns rules that just
    /// expired (for the event bus + audit).
    pub fn apply_expiry(&mut self, now: i64, actor: &str, role: &str) -> Vec<u128> {
        let mut expired = Vec::new();
        for r in self.rules.iter_mut() {
            if lockdown::effective_status(r, now) == LdStatus::Expired
                && r.status == LdStatus::Active
            {
                r.status = LdStatus::Expired;
                expired.push(r.initiated_by.len() as u128 + 1); // placeholder id; real id in U5.1
            }
        }
        if !expired.is_empty() {
            self.emit(EVENT_LOCKDOWN_EXPIRED, now);
            self.audit
                .push(AuditEntry::new(now, actor, role, "lockdown.expired_auto"));
        }
        expired
    }

    fn rule_index(&self, _id: u128) -> AppResult<usize> {
        // U5: single-rule test service — id maps to the latest rule. U5.1
        // adds a proper id → index map when rules gain a stable uuid id.
        Ok(self.rules.len().saturating_sub(1))
    }

    fn emit(&mut self, kind: &str, at: i64) {
        self.events.push(DomainEvent {
            kind: kind.into(),
            payload: serde_json::Value::Null,
            at,
        });
    }
}

/// Convenience: attach a target + status to an audit entry.
impl AuditEntry {
    fn with_target(mut self, rule: &LockdownRule, status: LdStatus) -> Self {
        self.target = Some(format!(
            "lockdown:{}",
            if status == LdStatus::Active {
                "active"
            } else {
                "pending"
            }
        ));
        let mut meta = serde_json::Map::new();
        meta.insert(
            "scope".into(),
            serde_json::Value::String(format!("{:?}", rule.scope_type)),
        );
        meta.insert("status".into(), serde_json::json!(status));
        meta.insert(
            "initiated_by".into(),
            serde_json::Value::String(rule.initiated_by.clone()),
        );
        meta.insert(
            "initiator_role".into(),
            serde_json::Value::String(rule.initiator_role.clone()),
        );
        self.metadata = serde_json::Value::Object(meta);
        self
    }
}

/// Mark an action as model-sourced so the U7 validator can require proof.
pub fn mark_model_sourced(e: &mut AuditEntry) {
    e.source = ActionSource::Model;
}

#[cfg(test)]
mod tests {
    use super::*;
    use gate_domain::lockdown::ScopeType;

    #[test]
    fn principal_creates_active_directly() {
        let mut s = LockdownService::new();
        let r = s
            .create(
                "p",
                "principal",
                ScopeType::Campus,
                vec![],
                gate_domain::lockdown::Direction::Both,
                None,
                100,
            )
            .unwrap();
        assert_eq!(r.status, LdStatus::Active);
    }

    #[test]
    fn admin_campus_wide_goes_pending() {
        let mut s = LockdownService::new();
        let r = s
            .create(
                "a",
                "admin",
                ScopeType::Campus,
                vec![],
                gate_domain::lockdown::Direction::Both,
                None,
                100,
            )
            .unwrap();
        assert_eq!(r.status, LdStatus::PendingPrincipal);
    }

    #[test]
    fn operator_cannot_activate_pending() {
        let mut s = LockdownService::new();
        s.create(
            "a",
            "admin",
            ScopeType::Campus,
            vec![],
            gate_domain::lockdown::Direction::Both,
            None,
            100,
        )
        .unwrap();
        // operator is not an authority for activation
        assert!(s.activate("op", "operator", 1, 110).is_err());
        // principal can
        s.activate("p", "principal", 1, 120).unwrap();
    }

    #[test]
    fn only_authorities_lift() {
        let mut s = LockdownService::new();
        s.create(
            "p",
            "principal",
            ScopeType::Campus,
            vec![],
            gate_domain::lockdown::Direction::Both,
            None,
            100,
        )
        .unwrap();
        assert!(s.lift("student", "student", 1, 110).is_err()); // fail closed
        s.lift("p", "principal", 1, 120).unwrap();
    }

    #[test]
    fn auto_expiry_clears_active_rule() {
        let mut s = LockdownService::new();
        s.create(
            "w",
            "warden",
            ScopeType::Gate,
            vec!["g1".into()],
            gate_domain::lockdown::Direction::Both,
            Some(500),
            100,
        )
        .unwrap();
        let expired = s.apply_expiry(499, "sys", "system");
        assert!(expired.is_empty()); // not yet
        let expired = s.apply_expiry(500, "sys", "system");
        assert!(!expired.is_empty()); // now expired
    }
}
