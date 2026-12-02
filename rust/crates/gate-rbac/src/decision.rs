//! Access decision types. Pure + serializable so interfaces can map to 403/401.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Decision {
    /// Authenticated and authorized.
    Allow,
    /// Not authenticated (no/invalid/expired token).
    DenyAuth,
    /// Authenticated but not authorized (role/permission/resource).
    DenyPermission,
    /// Active user required but account is inactive/suspended.
    DenyInactive,
}

impl Decision {
    /// HTTP status this decision maps to in the interfaces layer.
    pub fn status(&self) -> u16 {
        match self {
            Decision::Allow => 200,
            Decision::DenyAuth => 401,
            Decision::DenyInactive | Decision::DenyPermission => 403,
        }
    }

    /// Human label for logging / error messages.
    pub fn as_str(&self) -> &'static str {
        match self {
            Decision::Allow => "allow",
            Decision::DenyAuth => "deny_auth",
            Decision::DenyPermission => "deny_permission",
            Decision::DenyInactive => "deny_inactive",
        }
    }
}

impl std::fmt::Display for Decision {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decision_status_mapping() {
        assert_eq!(Decision::Allow.status(), 200);
        assert_eq!(Decision::DenyAuth.status(), 401);
        assert_eq!(Decision::DenyPermission.status(), 403);
        assert_eq!(Decision::DenyInactive.status(), 403);
    }
}
