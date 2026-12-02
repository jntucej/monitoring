//! Role registry mirror of `public.config_roles_registry`
//! (code, display_name, is_privileged, is_super, is_active).
//!
//! The real table is the source of truth; this is the in-process snapshot the
//! policy engine consumes. U2 loads it from Postgres via a SQLx provider; this
//! module holds the pure data + lookup so the engine stays framework-free.

use serde::{Deserialize, Serialize};

use crate::decision::Decision;

/// A role registry row.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Role {
    pub code: String,
    pub display_name: String,
    /// Privileged roles bypass most resource scoping (admin/sysadmin).
    pub is_privileged: bool,
    /// Super roles may update other users' roles.
    pub is_super: bool,
    pub is_active: bool,
}

impl Role {
    /// Canonical roles seeded by 20261010000000_role_registry + later migrations.
    pub fn seed() -> Vec<Self> {
        [
            ("sysadmin", "System Administrator", true, true),
            ("admin", "Administrator", true, false),
            ("warden", "Warden", false, false),
            ("operator", "Gate Operator", false, false),
            ("student", "Student", false, false),
            ("faculty", "Faculty", false, false),
            ("staff", "Staff", false, false),
            ("worker", "Worker", false, false),
            ("guardian", "Guardian", false, false),
            ("parent", "Parent", false, false),
            ("principal", "Principal", false, false),
            ("vice_principal", "Vice Principal", false, false),
            ("hod", "Head of Department", false, false),
            ("dean", "Dean", false, false),
            ("supervisor", "Supervisor", false, false),
            ("deputy_warden", "Deputy Warden", false, false),
            ("caretaker", "Caretaker", false, false),
        ]
        .iter()
        .map(|(c, d, priv_, sup)| Role {
            code: c.to_string(),
            display_name: d.to_string(),
            is_privileged: *priv_,
            is_super: *sup,
            is_active: true,
        })
        .collect()
    }
}

/// A read-only registry over the role table.
pub struct RoleRegistry {
    roles: Vec<Role>,
}

impl RoleRegistry {
    pub fn new(roles: Vec<Role>) -> Self {
        Self { roles }
    }

    pub fn seed() -> Self {
        Self::new(Role::seed())
    }

    pub fn get(&self, code: &str) -> Option<&Role> {
        self.roles.iter().find(|r| r.code == code)
    }

    /// Does this role pass a privileged-only requirement? Mirrors
    /// `requirePermission` (admin/sysadmin) and the `role:update` super check.
    pub fn is_privileged(&self, code: &str) -> bool {
        self.get(code).map(|r| r.is_privileged).unwrap_or(false)
    }

    pub fn is_super(&self, code: &str) -> bool {
        self.get(code).map(|r| r.is_super).unwrap_or(false)
    }

    /// Is the role known + active? Unknown/inactive roles fail closed.
    pub fn role_ok(&self, code: &str) -> bool {
        self.get(code).map(|r| r.is_active).unwrap_or(false)
    }
}

impl Default for RoleRegistry {
    fn default() -> Self {
        Self::seed()
    }
}

/// Privileged-role gate used by `requirePermission` (admin/sysadmin only).
pub fn require_privileged(registry: &RoleRegistry, role: &str) -> Decision {
    if !registry.role_ok(role) {
        return Decision::DenyPermission;
    }
    if registry.is_privileged(role) {
        Decision::Allow
    } else {
        Decision::DenyPermission
    }
}
