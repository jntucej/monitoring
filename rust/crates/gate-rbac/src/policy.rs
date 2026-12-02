//! The policy engine. Given a verified principal + requested access, return a
//! `Decision`. This is the authoritative "may I?" gate that Rust enforces.
//!
//! The concrete role/permission table is loaded from `role_registry` +
//! `permission_state_machine` in U2. For now the engine exposes the pure
//! decision function with an injectable permission source so it is testable.

use serde::{Deserialize, Serialize};

use crate::decision::Decision;

/// A verified principal after JWT + device binding (filled by the application
/// layer; RBAC only consumes it).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Principal {
    pub user_id: u64,
    /// The *effective* role after delegation (`resolveEffectiveRole`).
    pub role: String,
    /// Session version — used for invalidation checks (U3).
    pub session_version: u64,
    pub active: bool,
}

/// The requested access to a protected resource/operation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessRequest {
    pub permission: String,
    /// Optional resource scoping (e.g. "student:123").
    pub resource: Option<String>,
    pub operation: Option<String>,
}

/// Injected permission source. In U2 this is backed by the role_registry
/// tables via a Postgres/SQLx provider; the policy engine stays framework-free.
pub trait PermissionSource: Send + Sync {
    fn has_permission(&self, user_id: u64, permission: &str) -> bool;
    fn can_access_resource(&self, user_id: u64, resource: &str, operation: &str) -> bool;
}

#[derive(Default)]
/// In-memory permission source for tests and the in-process default.
pub struct MemoryPermissionSource {
    grants: Vec<(u64, String)>,
}

impl MemoryPermissionSource {
    pub fn new(grants: Vec<(u64, String)>) -> Self {
        Self { grants }
    }
}

impl PermissionSource for MemoryPermissionSource {
    fn has_permission(&self, user_id: u64, permission: &str) -> bool {
        self.grants
            .iter()
            .any(|(uid, p)| *uid == user_id && p == permission)
    }

    fn can_access_resource(&self, user_id: u64, resource: &str, operation: &str) -> bool {
        // Minimal: resource operations fall back to the permission check. U2
        // upgrades this to the real resource-operation table.
        self.has_permission(user_id, &format!("{resource}:{operation}"))
            || self.has_permission(user_id, resource)
    }
}

/// Decide access. Order mirrors `withAuthorization`:
/// 1. must be active (if the route does not allow inactive)
/// 2. must hold the permission
/// 3. must be able to access the resource+operation (if scoped)
pub fn decide(
    source: &dyn PermissionSource,
    principal: &Principal,
    req: &AccessRequest,
    allow_inactive: bool,
) -> Decision {
    if !principal.active && !allow_inactive {
        return Decision::DenyInactive;
    }
    if !source.has_permission(principal.user_id, &req.permission) {
        return Decision::DenyPermission;
    }
    if let (Some(res), Some(op)) = (&req.resource, &req.operation) {
        if !source.can_access_resource(principal.user_id, res, op) {
            return Decision::DenyPermission;
        }
    }
    Decision::Allow
}

#[cfg(test)]
mod tests {
    use super::*;

    fn principal(user: u64, role: &str) -> Principal {
        Principal {
            user_id: user,
            role: role.to_string(),
            session_version: 1,
            active: true,
        }
    }

    #[test]
    fn allow_with_permission() {
        let src = MemoryPermissionSource::new(vec![(1u64, "gate:read".to_string())]);
        let d = decide(
            &src,
            &principal(1, "operator"),
            &AccessRequest {
                permission: "gate:read".into(),
                resource: None,
                operation: None,
            },
            false,
        );
        assert_eq!(d, Decision::Allow);
    }

    #[test]
    fn deny_without_permission() {
        let src = MemoryPermissionSource::new(vec![]);
        let d = decide(
            &src,
            &principal(2, "student"),
            &AccessRequest {
                permission: "sysadmin:state".into(),
                resource: None,
                operation: None,
            },
            false,
        );
        assert_eq!(d, Decision::DenyPermission);
    }

    #[test]
    fn deny_inactive_unless_allowed() {
        let mut p = principal(3, "operator");
        p.active = false;
        let src = MemoryPermissionSource::new(vec![(3u64, "gate:read".to_string())]);
        let req = AccessRequest {
            permission: "gate:read".into(),
            resource: None,
            operation: None,
        };
        assert_eq!(decide(&src, &p, &req, false), Decision::DenyInactive);
        assert_eq!(decide(&src, &p, &req, true), Decision::Allow);
    }
}
