//! Identity & user-lifecycle domain.
//!
//! Faithful to the real `users` schema (database/schema.sql):
//! - role: the 23-value CHECK enum
//! - status: ACTIVE | LOCKED | SUSPENDED | DISABLED | DEPROVISIONED
//! - session_version: bumped on sensitive changes for immediate invalidation
//!
//! Mirrors the confirmed rules:
//! - role update is sysadmin-only (src/lib/authContext.ts validateUserOperation)
//! - deactivation / role-update bumps session_version (authContext.ts:77)
//!
//! Security invariants: fail-closed on unknown status transitions and unknown
//! roles; deprovisioned users are terminal.

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Account status, matching `users.status` CHECK.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum AccountStatus {
    Active,
    Locked,
    Suspended,
    Disabled,
    Deprovisioned,
}

impl AccountStatus {
    pub fn parse(raw: &str) -> Option<Self> {
        match raw.to_uppercase().as_str() {
            "ACTIVE" => Some(Self::Active),
            "LOCKED" => Some(Self::Locked),
            "SUSPENDED" => Some(Self::Suspended),
            "DISABLED" => Some(Self::Disabled),
            "DEPROVISIONED" => Some(Self::Deprovisioned),
            _ => None,
        }
    }

    /// Is the account able to authenticate? ACTIVE only.
    pub fn can_authenticate(&self) -> bool {
        matches!(self, Self::Active)
    }

    /// Is the account terminal (deprovisioned)? No reactivation.
    pub fn is_terminal(&self) -> bool {
        matches!(self, Self::Deprovisioned)
    }
}

/// The allowed status transitions. Everything else fails closed.
pub fn can_transition(from: AccountStatus, to: AccountStatus) -> bool {
    if to == from {
        return false; // no-op is not a transition
    }
    if from.is_terminal() {
        return false; // deprovisioned is terminal
    }
    match from {
        AccountStatus::Active => matches!(
            to,
            AccountStatus::Locked
                | AccountStatus::Suspended
                | AccountStatus::Disabled
                | AccountStatus::Deprovisioned
        ),
        AccountStatus::Locked => matches!(
            to,
            AccountStatus::Active
                | AccountStatus::Suspended
                | AccountStatus::Disabled
                | AccountStatus::Deprovisioned
        ),
        AccountStatus::Suspended => matches!(
            to,
            AccountStatus::Active | AccountStatus::Disabled | AccountStatus::Deprovisioned
        ),
        AccountStatus::Disabled => {
            matches!(to, AccountStatus::Active | AccountStatus::Deprovisioned)
        }
        AccountStatus::Deprovisioned => false,
    }
}

/// Which transitions require a session_version bump (sensitive identity change
/// that must invalidate existing sessions immediately — authContext.ts:77).
pub fn requires_session_invalidation(to: AccountStatus) -> bool {
    matches!(
        to,
        AccountStatus::Disabled | AccountStatus::Deprovisioned | AccountStatus::Suspended
    )
}

/// Role codes (the 23-value CHECK on users.role). Canonical set.
pub const ROLES: &[&str] = &[
    "operator",
    "admin",
    "sysadmin",
    "supervisor",
    "guardian",
    "parent",
    "hod",
    "student",
    "warden",
    "faculty",
    "staff",
    "worker",
    "visitor",
    "caretaker",
    "deputy_warden",
    "hostel_manager",
    "principal",
    "vice_principal",
    "oie",
    "exam_branch",
    "exam_superintendent",
    "mess_incharge",
    "emo",
];

/// A verified role? Unknown roles fail closed.
pub fn is_known_role(role: &str) -> bool {
    ROLES.contains(&role)
}

/// A user record (the subset the identity engine needs).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct User {
    pub user_id: u128,
    pub role: String,
    pub status: AccountStatus,
    pub session_version: u64,
    pub email: String,
    pub department_id: Option<String>,
    pub gate_id: Option<u128>,
    pub supervised_gates: Vec<u128>,
}

/// An identity mutation, validated by the engine.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum IdentityOp {
    Suspend,
    Reactivate,
    Disable,
    Deprovision,
    Unlock,
    /// Change role (sysadmin-only at the RBAC layer).
    ChangeRole,
}

/// Result of applying a transition.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum IdentityResult {
    /// Applied. `invalidates_session` tells the caller to bump session_version.
    Applied {
        user: User,
        invalidates_session: bool,
    },
    /// Transition not allowed from the current status.
    InvalidTransition {
        from: AccountStatus,
        to: AccountStatus,
    },
    /// Unknown role requested.
    UnknownRole(String),
}

/// Apply a lifecycle op to a user. Pure + deterministic.
pub fn apply_op(mut user: User, op: IdentityOp, new_role: Option<&str>) -> IdentityResult {
    let to = match op {
        IdentityOp::Suspend => AccountStatus::Suspended,
        IdentityOp::Reactivate | IdentityOp::Unlock => AccountStatus::Active,
        IdentityOp::Disable => AccountStatus::Disabled,
        IdentityOp::Deprovision => AccountStatus::Deprovisioned,
        IdentityOp::ChangeRole => user.status,
    };

    // Role change: validate the new role, keep status.
    if op == IdentityOp::ChangeRole {
        let role = new_role.unwrap_or_default();
        if !is_known_role(role) {
            return IdentityResult::UnknownRole(role.to_string());
        }
        user.role = role.to_string();
        // role update always invalidates sessions (authContext.ts:77)
        return IdentityResult::Applied {
            user,
            invalidates_session: true,
        };
    }

    // Status transition.
    if !can_transition(user.status, to) {
        return IdentityResult::InvalidTransition {
            from: user.status,
            to,
        };
    }
    user.status = to;
    let invalidate = requires_session_invalidation(to);
    if invalidate {
        user.session_version += 1;
    }
    IdentityResult::Applied {
        user,
        invalidates_session: invalidate,
    }
}

/// An audit entry for a sensitive identity change.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct IdentityAudit {
    pub user_id: u128,
    pub op: IdentityOp,
    pub from_status: AccountStatus,
    pub to_status: AccountStatus,
    pub role_changed: bool,
    pub actor_role: String,
}

/// An in-memory identity store (U9.1 swaps in SQLx).
#[derive(Debug, Clone, Default)]
pub struct IdentityStore {
    users: std::collections::HashMap<u128, User>,
    pub audit: Vec<IdentityAudit>,
}

impl IdentityStore {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn upsert(&mut self, user: User) {
        self.users.insert(user.user_id, user);
    }

    pub fn get(&self, id: u128) -> Option<&User> {
        self.users.get(&id)
    }

    /// Apply an op, recording the audit. Fails closed on unknown user.
    pub fn apply(
        &mut self,
        user_id: u128,
        op: IdentityOp,
        new_role: Option<&str>,
        actor_role: &str,
    ) -> Result<(User, bool), DomainError> {
        let user = self
            .users
            .get(&user_id)
            .cloned()
            .ok_or(DomainError::GateNotFound(user_id.to_string()))?;
        let before = user.clone();
        let res = apply_op(user, op, new_role);
        match res {
            IdentityResult::Applied {
                user,
                invalidates_session,
            } => {
                self.audit.push(IdentityAudit {
                    user_id,
                    op,
                    from_status: before.status,
                    to_status: user.status,
                    role_changed: op == IdentityOp::ChangeRole,
                    actor_role: actor_role.into(),
                });
                self.users.insert(user_id, user.clone());
                Ok((user, invalidates_session))
            }
            IdentityResult::InvalidTransition { from, to } => Err(DomainError::Invariant(format!(
                "invalid transition {from:?} -> {to:?}"
            ))),
            IdentityResult::UnknownRole(r) => {
                Err(DomainError::Invariant(format!("unknown role: {r}")))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn user() -> User {
        User {
            user_id: 1,
            role: "student".into(),
            status: AccountStatus::Active,
            session_version: 3,
            email: "s@x.edu".into(),
            department_id: None,
            gate_id: None,
            supervised_gates: Vec::new(),
        }
    }

    #[test]
    fn active_can_suspend_then_reactivate() {
        let mut s = IdentityStore::new();
        s.upsert(user());
        let (u, inv) = s.apply(1, IdentityOp::Suspend, None, "sysadmin").unwrap();
        assert_eq!(u.status, AccountStatus::Suspended);
        assert!(inv); // suspension invalidates
        assert_eq!(u.session_version, 4);
        let (u, _) = s
            .apply(1, IdentityOp::Reactivate, None, "sysadmin")
            .unwrap();
        assert_eq!(u.status, AccountStatus::Active);
    }

    #[test]
    fn deprovisioned_is_terminal() {
        let mut s = IdentityStore::new();
        s.upsert(user());
        s.apply(1, IdentityOp::Deprovision, None, "sysadmin")
            .unwrap();
        assert!(s
            .apply(1, IdentityOp::Reactivate, None, "sysadmin")
            .is_err());
    }

    #[test]
    fn role_change_invalidates_session_and_audits() {
        let mut s = IdentityStore::new();
        s.upsert(user());
        let (u, inv) = s
            .apply(1, IdentityOp::ChangeRole, Some("faculty"), "sysadmin")
            .unwrap();
        assert_eq!(u.role, "faculty");
        assert!(inv);
        assert_eq!(s.audit.len(), 1);
        assert!(s.audit[0].role_changed);
    }

    #[test]
    fn unknown_role_fails_closed() {
        let mut s = IdentityStore::new();
        s.upsert(user());
        assert!(s
            .apply(1, IdentityOp::ChangeRole, Some("hacker"), "sysadmin")
            .is_err());
    }

    #[test]
    fn unknown_user_fails_closed() {
        let mut s = IdentityStore::new();
        assert!(s.apply(999, IdentityOp::Suspend, None, "sysadmin").is_err());
    }

    #[test]
    fn status_parse_known_only() {
        assert_eq!(AccountStatus::parse("active"), Some(AccountStatus::Active));
        assert_eq!(
            AccountStatus::parse("DEPROVISIONED"),
            Some(AccountStatus::Deprovisioned)
        );
        assert_eq!(AccountStatus::parse("bogus"), None);
    }

    #[test]
    fn all_roles_are_known() {
        for r in ROLES {
            assert!(is_known_role(r), "missing role {r}");
        }
        assert!(!is_known_role("superman"));
    }
}
