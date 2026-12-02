//! JWT verification + device-binding checks.
//!
//! Mirrors `src/lib/auth-token.ts` (`verifyAccessToken`) and
//! `src/lib/device-binding.ts` (`checkDeviceBinding`, the `dh` claim).
//!
//! The exact claim layout (sub, role, dv/session-version, dh, exp) is finalized
//! in U3 against the real token signer. This skeleton documents the intent and
//! exposes a typed `TokenClaims` the rest of the core will consume.

use serde::{Deserialize, Serialize};

/// Claims we expect on a Gate Monitor access token. `dv` is the device hash
/// used for binding; `sv` is the session version (invalidation).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TokenClaims {
    pub sub: String,
    pub role: String,
    pub exp: i64,
    #[serde(default)]
    pub sv: Option<u64>,
    #[serde(default)]
    pub dh: Option<String>,
}

/// A verified principal + claims, ready for the RBAC engine (application →
/// gate-rbac). The interfaces layer produces this after verifying the token.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerifiedToken {
    pub claims: TokenClaims,
}

impl VerifiedToken {
    /// Is the token's device-binding present and non-empty?
    pub fn has_device_binding(&self) -> bool {
        self.claims
            .dh
            .as_deref()
            .map(|d| !d.is_empty())
            .unwrap_or(false)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn device_binding_detection() {
        let vt = VerifiedToken {
            claims: TokenClaims {
                sub: "u1".into(),
                role: "operator".into(),
                exp: 0,
                sv: Some(3),
                dh: Some("abc".into()),
            },
        };
        assert!(vt.has_device_binding());
        assert!(vt.claims.sv == Some(3));
    }

    #[test]
    fn empty_or_missing_binding_is_false() {
        let vt = VerifiedToken {
            claims: TokenClaims {
                sub: "u1".into(),
                role: "operator".into(),
                exp: 0,
                sv: None,
                dh: None,
            },
        };
        assert!(!vt.has_device_binding());
    }
}
