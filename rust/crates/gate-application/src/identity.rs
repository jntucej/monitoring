//! Identity use-cases: RBAC-gated lifecycle ops. Mirrors the authority model:
//! - role change: sysadmin-only (authContext.ts:457)
//! - suspend/disable/deprovision/reactivate: privileged (admin/sysadmin)
//! - every sensitive op is audited; role-change + deactivate bump session_version

use gate_domain::identity::{IdentityOp, IdentityStore};
use gate_rbac::decision::Decision;

use crate::{AppError, AppResult};

/// Who may perform each identity op. Fail-closed: unknown/insufficient role
/// is denied.
pub fn authority_for(op: IdentityOp, role: &str) -> Decision {
    match op {
        // Role change is sysadmin-only.
        IdentityOp::ChangeRole => {
            if role == "sysadmin" {
                Decision::Allow
            } else {
                Decision::DenyPermission
            }
        }
        // Status changes: privileged (admin/sysadmin). Principal cannot disable
        // a student unilaterally — that's an admin action in the app.
        IdentityOp::Suspend
        | IdentityOp::Disable
        | IdentityOp::Deprovision
        | IdentityOp::Reactivate
        | IdentityOp::Unlock => {
            if matches!(role, "admin" | "sysadmin") {
                Decision::Allow
            } else {
                Decision::DenyPermission
            }
        }
    }
}

/// Apply an identity op through the authority gate + store.
pub fn apply_identity_op(
    store: &mut IdentityStore,
    user_id: u128,
    op: IdentityOp,
    new_role: Option<&str>,
    actor_role: &str,
) -> AppResult<(gate_domain::identity::User, bool)> {
    match authority_for(op, actor_role) {
        Decision::Allow => store
            .apply(user_id, op, new_role, actor_role)
            .map_err(AppError::Domain),
        d @ Decision::DenyPermission | d @ Decision::DenyInactive | d @ Decision::DenyAuth => {
            Err(AppError::RbacDenied(d))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use gate_domain::identity::AccountStatus;

    fn store() -> IdentityStore {
        let mut s = IdentityStore::new();
        s.upsert(gate_domain::identity::User {
            user_id: 1,
            role: "student".into(),
            status: AccountStatus::Active,
            session_version: 0,
            email: "s@x.edu".into(),
            department_id: None,
            gate_id: None,
            supervised_gates: Vec::new(),
        });
        s
    }

    #[test]
    fn sysadmin_can_change_role() {
        let mut s = store();
        let (u, inv) = apply_identity_op(
            &mut s,
            1,
            IdentityOp::ChangeRole,
            Some("faculty"),
            "sysadmin",
        )
        .unwrap();
        assert_eq!(u.role, "faculty");
        assert!(inv);
    }

    #[test]
    fn admin_cannot_change_role_only_sysadmin() {
        let mut s = store();
        assert!(
            apply_identity_op(&mut s, 1, IdentityOp::ChangeRole, Some("faculty"), "admin").is_err()
        );
    }

    #[test]
    fn admin_can_suspend_student() {
        let mut s = store();
        let (u, inv) = apply_identity_op(&mut s, 1, IdentityOp::Suspend, None, "admin").unwrap();
        assert_eq!(u.status, AccountStatus::Suspended);
        assert!(inv);
    }

    #[test]
    fn student_cannot_suspend_another() {
        let mut s = store();
        assert!(apply_identity_op(&mut s, 1, IdentityOp::Suspend, None, "student").is_err());
    }

    #[test]
    fn principal_cannot_disable() {
        let mut s = store();
        assert!(apply_identity_op(&mut s, 1, IdentityOp::Disable, None, "principal").is_err());
    }
}
