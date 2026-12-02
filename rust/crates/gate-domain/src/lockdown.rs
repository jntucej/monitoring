//! Lockdown domain: rule state machine, authority, expiry, gate evaluation.
//!
//! Mirrors `lockdown_broadcasts` (JSONB rule payload) + the authority split in
//! `src/lib/lockdown-rules.ts` + the evaluation in `src/server/policy/lockdown.ts`:
//!
//!   - principal creates  -> ACTIVE immediately
//!   - admin/supervisor campus-wide -> PENDING_PRINCIPAL (needs two-person co-sign)
//!   - admin/supervisor narrow hold -> ACTIVE (time-boxed)
//!   - lift: only principal / delegated vice_principal / sysadmin break-glass
//!   - only ACTIVE rules block; PENDING does not; EXPIRED auto-clears
//!
//! Security invariants (rule 16): fail-closed on unknown transitions; an
//! unauthorized role can never move a rule to a state that blocks or lifts.

use serde::{Deserialize, Serialize};

/// Lockdown scope types (the 8 from the real engine).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ScopeType {
    Campus,
    Gate,
    Role,
    Persona,
    Department,
    HostelBlock,
    ClassSection,
    User,
}

/// Direction control.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Direction {
    In,
    Out,
    Both,
}

/// Status. Only `Active` blocks; `Expired` is a terminal auto-state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum LdStatus {
    PendingPrincipal,
    Active,
    Lifted,
    Expired,
}

/// A typed lockdown rule (the JSONB payload, extended).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LockdownRule {
    pub scope_type: ScopeType,
    pub target_values: Vec<String>,
    pub direction: Direction,
    pub status: LdStatus,
    pub expires_at: Option<i64>, // unix secs; None = no auto-expiry
    pub initiated_by: String,
    pub initiator_role: String,
}

/// The allowed status transitions. Only these moves are legal; everything
/// else fails closed. This is the authoritative state machine.
pub fn can_transition(from: LdStatus, to: LdStatus) -> bool {
    match (from, to) {
        // pending -> active (principal co-sign) or -> lifted (cancelled)
        (LdStatus::PendingPrincipal, LdStatus::Active) => true,
        (LdStatus::PendingPrincipal, LdStatus::Lifted) => true,
        // active -> lifted (authorized lift) or -> expired (time-box)
        (LdStatus::Active, LdStatus::Lifted) => true,
        (LdStatus::Active, LdStatus::Expired) => true,
        // terminal states do not move
        (LdStatus::Lifted, _) | (LdStatus::Expired, _) => false,
        _ => false,
    }
}

/// Who may perform each transition, given the initiator's role. Mirrors the
/// `src/lib/lockdown-rules.ts` authority split. `Lifted` from `Active`
/// requires principal / vice-principal / sysadmin (break-glass).
pub fn may_transition(role: &str, from: LdStatus, to: LdStatus) -> bool {
    if !can_transition(from, to) {
        return false; // illegal move — fail closed
    }
    match to {
        // Approving a pending rule: principal (co-sign) or sysadmin break-glass.
        LdStatus::Active => matches!(role, "principal" | "vice_principal" | "sysadmin"),
        // Lifting an active rule: principal / vice_principal / sysadmin only.
        LdStatus::Lifted => matches!(role, "principal" | "vice_principal" | "sysadmin"),
        // Expiry is system-driven, not role-driven (auto at expires_at).
        LdStatus::Expired => true,
        _ => false,
    }
}

/// Is this rule currently blocking? Only ACTIVE blocks; PENDING does NOT
/// (matches `findActive` — a PENDING_PRINCIPAL rule is not yet enforceable).
pub fn is_blocking(rule: &LockdownRule) -> bool {
    rule.status == LdStatus::Active
}

/// Resolve the status after time passes. An ACTIVE rule past `expires_at`
/// becomes EXPIRED; others are unchanged. Pure, testable.
pub fn effective_status(rule: &LockdownRule, now: i64) -> LdStatus {
    match (rule.status, rule.expires_at) {
        (LdStatus::Active, Some(exp)) if exp <= now => LdStatus::Expired,
        (LdStatus::Active, _) => LdStatus::Active,
        _ => rule.status,
    }
}

/// Does this rule target a specific gate? Used by gate-scoped evaluation.
pub fn targets_gate(rule: &LockdownRule, gate_id: &str) -> bool {
    rule.scope_type == ScopeType::Gate && rule.target_values.iter().any(|t| t == gate_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(status: LdStatus, role: &str) -> LockdownRule {
        LockdownRule {
            scope_type: ScopeType::Campus,
            target_values: Vec::new(),
            direction: Direction::Both,
            status,
            expires_at: None,
            initiated_by: "u".into(),
            initiator_role: role.into(),
        }
    }

    #[test]
    fn only_active_blocks() {
        assert!(is_blocking(&rule(LdStatus::Active, "principal")));
        assert!(!is_blocking(&rule(LdStatus::PendingPrincipal, "admin")));
        assert!(!is_blocking(&rule(LdStatus::Lifted, "sysadmin")));
    }

    #[test]
    fn legal_transitions() {
        assert!(can_transition(LdStatus::PendingPrincipal, LdStatus::Active));
        assert!(can_transition(LdStatus::Active, LdStatus::Lifted));
        assert!(!can_transition(LdStatus::Lifted, LdStatus::Active)); // terminal
        assert!(!can_transition(LdStatus::Active, LdStatus::Active)); // no-op
    }

    #[test]
    fn unauthorized_role_cannot_activate_pending() {
        // admin cannot self-approve a pending rule (needs principal co-sign).
        assert!(!may_transition(
            "admin",
            LdStatus::PendingPrincipal,
            LdStatus::Active
        ));
        assert!(may_transition(
            "principal",
            LdStatus::PendingPrincipal,
            LdStatus::Active
        ));
    }

    #[test]
    fn only_authorities_can_lift_active() {
        assert!(!may_transition(
            "operator",
            LdStatus::Active,
            LdStatus::Lifted
        ));
        assert!(!may_transition(
            "student",
            LdStatus::Active,
            LdStatus::Lifted
        ));
        assert!(may_transition(
            "principal",
            LdStatus::Active,
            LdStatus::Lifted
        ));
        assert!(may_transition(
            "vice_principal",
            LdStatus::Active,
            LdStatus::Lifted
        ));
        assert!(may_transition(
            "sysadmin",
            LdStatus::Active,
            LdStatus::Lifted
        ));
    }

    #[test]
    fn expired_rule_stops_blocking() {
        let mut r = rule(LdStatus::Active, "principal");
        r.expires_at = Some(100);
        assert_eq!(effective_status(&r, 99), LdStatus::Active);
        assert_eq!(effective_status(&r, 100), LdStatus::Expired); // boundary
        assert_eq!(effective_status(&r, 101), LdStatus::Expired);
    }

    #[test]
    fn gate_scoped_targeting() {
        let mut r = rule(LdStatus::Active, "warden");
        r.scope_type = ScopeType::Gate;
        r.target_values = vec!["g1".into(), "g2".into()];
        assert!(targets_gate(&r, "g1"));
        assert!(!targets_gate(&r, "g3"));
    }
}
