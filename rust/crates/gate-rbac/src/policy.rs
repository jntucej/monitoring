//! The policy engine. Faithful mirror of `authContext.ts` +
//! `entityAuthorization.ts`. Given a verified principal + requested access,
//! return a `Decision`. This is the authoritative "may I?" gate.
//!
//! The engine is pure + injectable (a `RoleRegistry` + resource-ownership
//! source) so it is unit-testable without Postgres. U2 adds the SQLx-backed
//! ownership source; for now the engine documents the real rules and a
//! minimal in-memory ownership source backs the tests.

use serde::{Deserialize, Serialize};

use crate::decision::Decision;
use crate::role_registry::{require_privileged, RoleRegistry};

/// A verified principal after JWT + device binding (filled by the application
/// layer; RBAC only consumes it). Mirrors `AuthContext` fields the engine needs.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Principal {
    pub user_id: String,
    /// Primary role. Multi-role is represented by the caller checking each.
    pub role: String,
    pub status_active: bool,
    /// Operator's assigned gate, or warden/supervisor supervised gates.
    pub gate_id: Option<String>,
    pub supervised_gates: Vec<String>,
    /// HOD/faculty department scoping.
    pub department_id: Option<String>,
    /// Parent → child student mapping (for parent access checks).
    pub child_ids: Vec<String>,
    /// Session version (invalidation, U3).
    pub session_version: u64,
}

impl Principal {
    pub fn new(user_id: &str, role: &str) -> Self {
        Self {
            user_id: user_id.into(),
            role: role.into(),
            status_active: true,
            gate_id: None,
            supervised_gates: Vec::new(),
            department_id: None,
            child_ids: Vec::new(),
            session_version: 1,
        }
    }
}

/// The kind of protected resource being accessed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ResourceKind {
    User,
    Gate,
    Student,
    Pass,
    Log,
}

/// A requested access to a protected resource/operation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessRequest {
    pub kind: ResourceKind,
    /// The target resource id (e.g. user id, gate id, student roll, pass id).
    pub target: String,
    /// Operation verb: "read" | "update" | "role:update" | "log" ...
    pub operation: String,
}

/// Resource-ownership lookups the engine needs. Injected so the engine is
/// framework-free; backed by Postgres in U2.
pub trait OwnershipSource: Send + Sync {
    /// The student id a pass belongs to.
    fn pass_belongs_to(&self, pass_id: &str) -> Option<String>;
    /// The author user id of a log entry.
    fn log_author(&self, log_id: &str) -> Option<String>;
    /// Is `candidate` the child of `parent_user`?
    fn is_child(&self, parent_user: &str, candidate: &str) -> bool;
}

/// In-memory ownership source for tests.
#[derive(Default)]
pub struct MemoryOwnership {
    pass_owner: Vec<(String, String)>,
    log_author: Vec<(String, String)>,
    children: Vec<(String, String)>, // (parent, child)
}

impl MemoryOwnership {
    pub fn new() -> Self {
        Self::default()
    }
}

impl OwnershipSource for MemoryOwnership {
    fn pass_belongs_to(&self, pass_id: &str) -> Option<String> {
        self.pass_owner
            .iter()
            .find(|(p, _)| p == pass_id)
            .map(|(_, o)| o.clone())
    }
    fn log_author(&self, log_id: &str) -> Option<String> {
        self.log_author
            .iter()
            .find(|(l, _)| l == log_id)
            .map(|(_, a)| a.clone())
    }
    fn is_child(&self, parent_user: &str, candidate: &str) -> bool {
        self.children
            .iter()
            .any(|(p, c)| p == parent_user && c == candidate)
    }
}

/// The authoritative decision. Order mirrors the security chain:
/// 1. active check (unless allow_inactive)
/// 2. kind-specific scoping
/// 3. privileged-role gate for cross-user operations
pub fn decide(
    registry: &RoleRegistry,
    ownership: &dyn OwnershipSource,
    principal: &Principal,
    req: &AccessRequest,
    allow_inactive: bool,
) -> Decision {
    if !principal.status_active && !allow_inactive {
        return Decision::DenyInactive;
    }
    match req.kind {
        ResourceKind::User => decide_user(registry, principal, req),
        ResourceKind::Gate => decide_gate(registry, principal, req),
        ResourceKind::Student => decide_student(registry, ownership, principal, req),
        ResourceKind::Pass => decide_pass(registry, ownership, principal, req),
        ResourceKind::Log => decide_log(registry, ownership, principal, req),
    }
}

fn decide_user(registry: &RoleRegistry, p: &Principal, req: &AccessRequest) -> Decision {
    // Self access: any active user reads/updates themselves (non-privileged
    // cannot `role:update` even on self).
    if req.target == p.user_id {
        if req.operation == "role:update" && !registry.is_super(&p.role) {
            return Decision::DenyPermission;
        }
        return Decision::Allow;
    }
    // Cross-user: privileged only; `role:update` needs super.
    if !registry.is_privileged(&p.role) {
        return Decision::DenyPermission;
    }
    if req.operation == "role:update" && !registry.is_super(&p.role) {
        return Decision::DenyPermission;
    }
    Decision::Allow
}

fn decide_gate(registry: &RoleRegistry, p: &Principal, req: &AccessRequest) -> Decision {
    let gate = req.target.as_str();
    // Privileged roles (admin/sysadmin) manage any gate.
    if registry.is_privileged(&p.role) {
        return Decision::Allow;
    }
    // Operator assigned to that gate.
    if p.gate_id.as_deref() == Some(gate) {
        return Decision::Allow;
    }
    // Supervisor / warden / deputy warden supervising that gate.
    if p.supervised_gates.iter().any(|g| g == gate) {
        return Decision::Allow;
    }
    // Read-only for any role is NOT granted by default in the current model:
    // gate detail is scoped. Fail closed.
    Decision::DenyPermission
}

fn decide_student(
    registry: &RoleRegistry,
    o: &dyn OwnershipSource,
    p: &Principal,
    req: &AccessRequest,
) -> Decision {
    let target = req.target.as_str();
    // Self.
    if target == p.user_id {
        return Decision::Allow;
    }
    // Parent → child.
    if o.is_child(&p.user_id, target) {
        return Decision::Allow;
    }
    // Privileged.
    if registry.is_privileged(&p.role) {
        return Decision::Allow;
    }
    Decision::DenyPermission
}

fn decide_pass(
    registry: &RoleRegistry,
    o: &dyn OwnershipSource,
    p: &Principal,
    req: &AccessRequest,
) -> Decision {
    let owner = match o.pass_belongs_to(&req.target) {
        Some(o) => o,
        None => return Decision::DenyPermission, // not-found → deny (safe)
    };
    if owner == p.user_id {
        return Decision::Allow;
    }
    if o.is_child(&p.user_id, &owner) {
        return Decision::Allow;
    }
    if registry.is_privileged(&p.role) {
        return Decision::Allow;
    }
    Decision::DenyPermission
}

fn decide_log(
    registry: &RoleRegistry,
    o: &dyn OwnershipSource,
    p: &Principal,
    req: &AccessRequest,
) -> Decision {
    let author = o.log_author(&req.target);
    if registry.is_privileged(&p.role) {
        return Decision::Allow;
    }
    if let Some(a) = author {
        if a == p.user_id || o.is_child(&p.user_id, &a) {
            return Decision::Allow;
        }
    }
    // Supervisor/warden supervising the gate this log belongs to. The engine
    // does not know the log's gate here; U2 can extend the source to expose it.
    Decision::DenyPermission
}

/// Convenience wrapper around `requirePermission` (admin/sysadmin only).
pub fn require_permission(registry: &RoleRegistry, p: &Principal) -> Decision {
    if !p.status_active {
        return Decision::DenyInactive;
    }
    require_privileged(registry, &p.role)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reg() -> RoleRegistry {
        RoleRegistry::seed()
    }
    fn own() -> MemoryOwnership {
        let mut o = MemoryOwnership::new();
        // (pass, owner)
        o.pass_owner = vec![("p1".into(), "s100".into())];
        // (log, author)
        o.log_author = vec![("g1".into(), "s200".into())];
        // (parent, child)
        o.children = vec![("par1".into(), "s100".into())];
        o
    }

    #[test]
    fn operator_assigned_gate_allows() {
        let p = Principal {
            gate_id: Some("gate-A".into()),
            ..Principal::new("u9", "operator")
        };
        assert_eq!(
            decide(
                &reg(),
                &own(),
                &p,
                &AccessRequest {
                    kind: ResourceKind::Gate,
                    target: "gate-A".into(),
                    operation: "read".into()
                },
                false
            ),
            Decision::Allow
        );
    }

    #[test]
    fn operator_unassigned_gate_denies() {
        let p = Principal {
            gate_id: Some("gate-A".into()),
            ..Principal::new("u9", "operator")
        };
        assert_eq!(
            decide(
                &reg(),
                &own(),
                &p,
                &AccessRequest {
                    kind: ResourceKind::Gate,
                    target: "gate-B".into(),
                    operation: "read".into()
                },
                false
            ),
            Decision::DenyPermission
        );
    }

    #[test]
    fn admin_manages_any_gate() {
        let p = Principal::new("u1", "admin");
        assert_eq!(
            decide(
                &reg(),
                &own(),
                &p,
                &AccessRequest {
                    kind: ResourceKind::Gate,
                    target: "gate-Z".into(),
                    operation: "update".into()
                },
                false
            ),
            Decision::Allow
        );
    }

    #[test]
    fn privilege_escalation_blocked_on_role_update_by_non_super() {
        // admin (privileged, not super) tries to change another user's role.
        let p = Principal::new("u1", "admin");
        let req = AccessRequest {
            kind: ResourceKind::User,
            target: "s100".into(),
            operation: "role:update".into(),
        };
        assert_eq!(
            decide(&reg(), &own(), &p, &req, false),
            Decision::DenyPermission
        );
        // sysadmin (super) can.
        let p2 = Principal::new("u0", "sysadmin");
        assert_eq!(decide(&reg(), &own(), &p2, &req, false), Decision::Allow);
    }

    #[test]
    fn horizontal_bypass_blocked_for_student() {
        // student s100 cannot read another student s300.
        let p = Principal::new("s100", "student");
        let req = AccessRequest {
            kind: ResourceKind::Student,
            target: "s300".into(),
            operation: "read".into(),
        };
        assert_eq!(
            decide(&reg(), &own(), &p, &req, false),
            Decision::DenyPermission
        );
    }

    #[test]
    fn parent_accesses_child_pass() {
        let p = Principal::new("par1", "parent");
        let req = AccessRequest {
            kind: ResourceKind::Pass,
            target: "p1".into(),
            operation: "read".into(),
        };
        assert_eq!(decide(&reg(), &own(), &p, &req, false), Decision::Allow);
    }

    #[test]
    fn student_accesses_own_pass() {
        let p = Principal::new("s100", "student");
        let req = AccessRequest {
            kind: ResourceKind::Pass,
            target: "p1".into(),
            operation: "read".into(),
        };
        assert_eq!(decide(&reg(), &own(), &p, &req, false), Decision::Allow);
    }

    #[test]
    fn inactive_user_denied_unless_allowed() {
        let mut p = Principal::new("u1", "admin");
        p.status_active = false;
        let req = AccessRequest {
            kind: ResourceKind::Gate,
            target: "g".into(),
            operation: "read".into(),
        };
        assert_eq!(
            decide(&reg(), &own(), &p, &req, false),
            Decision::DenyInactive
        );
        assert_eq!(decide(&reg(), &own(), &p, &req, true), Decision::Allow);
    }

    #[test]
    fn unknown_role_fails_closed() {
        // A role not in the registry → is_privileged false → cross-user deny.
        let p = Principal::new("u7", "hacker");
        let req = AccessRequest {
            kind: ResourceKind::User,
            target: "s100".into(),
            operation: "read".into(),
        };
        assert_eq!(
            decide(&reg(), &own(), &p, &req, false),
            Decision::DenyPermission
        );
    }

    #[test]
    fn require_permission_is_admin_only() {
        let p = Principal::new("u1", "admin");
        assert_eq!(require_permission(&reg(), &p), Decision::Allow);
        let p2 = Principal::new("u9", "operator");
        assert_eq!(require_permission(&reg(), &p2), Decision::DenyPermission);
    }
}
