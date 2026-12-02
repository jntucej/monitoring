//! JWT verification + device binding.
//!
//! Faithful mirror of `src/lib/auth-token.ts`:
//! - HS256, kid-based key ring (`AUTH_JWT_SECRETS=kid1:secret1,...`, secrets >= 32 bytes)
//! - access tokens carry `token_type:"access"`; refresh used as access is rejected
//!   (token-confusion prevention)
//! - device binding: `dh` claim = SHA-256 hex of the raw device cookie; a kiosk
//!   session has no `dh` → the device check is skipped, never a mismatch
//!
//! Secrets come from the same `.env` compose uses (rule 10); they are never logged.

use jsonwebtoken::TokenData;
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

/// A single key-ring entry.
#[derive(Debug, Clone)]
pub struct KeyEntry {
    pub kid: String,
    pub key: Vec<u8>,
}

/// The claim subset Gate Monitor needs on an access token.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AccessTokenClaims {
    pub sub: String,
    #[serde(default)]
    pub role: Option<String>,
    #[serde(default)]
    pub id: Option<String>,
    #[serde(default)]
    pub account_status: Option<String>,
    #[serde(rename = "token_type", default)]
    pub token_type: Option<String>,
    /// SHA-256 hex of the presenting device id. `None` for kiosk.
    #[serde(default)]
    pub dh: Option<String>,
    #[serde(default)]
    pub jti: Option<String>,
    pub exp: i64,
    #[serde(default)]
    pub iat: Option<i64>,
}

/// Result of verifying an access token.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VerifiedToken {
    pub claims: AccessTokenClaims,
}

impl VerifiedToken {
    pub fn user_id(&self) -> &str {
        &self.claims.sub
    }
    pub fn role(&self) -> &str {
        self.claims.role.as_deref().unwrap_or("")
    }
    /// Device-binding present and non-empty?
    pub fn has_device_binding(&self) -> bool {
        self.claims
            .dh
            .as_deref()
            .map(|d| !d.is_empty())
            .unwrap_or(false)
    }
}

/// Parse `AUTH_JWT_SECRETS` (or `AUTH_JWT_SECRET` legacy) into a key ring.
/// First entry is the current signing key; the rest are verification-only
/// rotation grace keys. Secrets must be >= 32 bytes.
pub fn parse_key_ring(raw: &str) -> Result<Vec<KeyEntry>, String> {
    if raw.is_empty() {
        return Err("empty key ring".into());
    }
    let mut ring = Vec::new();
    for entry in raw.split(',') {
        let (kid, secret) = match entry.split_once(':') {
            Some((k, s)) => (k.trim(), s.trim()),
            None => return Err(format!("invalid key-ring entry (no ':'): <{entry}>")),
        };
        if kid.is_empty() || secret.len() < 32 {
            return Err(format!(
                "key ring entry {kid:?} must have a secret >= 32 bytes"
            ));
        }
        ring.push(KeyEntry {
            kid: kid.to_string(),
            key: secret.as_bytes().to_vec(),
        });
    }
    Ok(ring)
}

/// Verify an access token against the key ring. Returns the decoded claims.
/// Rejects: malformed, bad signature, expired, wrong token_type, missing sub.
pub fn verify_access_token(
    token: &str,
    ring: &[KeyEntry],
    now: i64,
) -> Result<VerifiedToken, String> {
    let mut last_err = String::new();
    for entry in ring {
        let mut validation = Validation::new(Algorithm::HS256);
        validation.leeway = 30; // 30s clock skew, matches jose default tolerance
        validation.validate_exp = false; // we enforce exp against caller clock via claims.exp < now below

        let decoding = DecodingKey::from_secret(&entry.key);
        match jsonwebtoken::decode::<AccessTokenClaims>(token, &decoding, &validation) {
            Ok(TokenData { claims, .. }) => {
                // Token-class check: must be an access token (token-confusion prevention).
                if claims.token_type.as_deref() != Some("access") {
                    last_err = "token class mismatch (expected access)".into();
                    continue;
                }
                if claims.sub.is_empty() {
                    last_err = "missing sub".into();
                    continue;
                }
                // Enforce expiry with a fresh check against `now` (belt-and-braces
                // over validation, so callers control the clock in tests).
                if claims.exp < now {
                    last_err = "token expired".into();
                    continue;
                }
                return Ok(VerifiedToken { claims });
            }
            Err(e) => {
                last_err = e.to_string();
                continue;
            }
        }
    }
    Err(last_err)
}

/// Sign an access token (for tests + issuing). Mirrors `signAccessToken`.
pub fn sign_access_token(
    kid: &str,
    key: &[u8],
    sub: &str,
    role: &str,
    device_id: Option<&str>,
    ttl_secs: i64,
    now: i64,
) -> Result<String, String> {
    let claims = AccessTokenClaims {
        sub: sub.to_string(),
        role: Some(role.to_string()),
        id: Some(sub.to_string()),
        account_status: Some("active".into()),
        token_type: Some("access".into()),
        dh: device_id.map(hash_device),
        jti: Some(format!("jti-{sub}")),
        exp: now + ttl_secs,
        iat: Some(now),
    };
    let header = Header::new(Algorithm::HS256);
    let hs = Header {
        kid: Some(kid.to_string()),
        ..header
    };
    let enc = EncodingKey::from_secret(key);
    jsonwebtoken::encode(&hs, &claims, &enc).map_err(|e| e.to_string())
}

/// SHA-256 hex of a device id — the `dh` binding claim value.
pub fn hash_device(device_id: &str) -> String {
    let mut h = Sha256::new();
    h.update(device_id.as_bytes());
    let mut out = String::new();
    for b in h.finalize().iter() {
        out.push_str(&format!("{:02x}", b));
    }
    out
}

/// Device-binding check. If the token has no `dh` (kiosk), skip. Otherwise the
/// presented device id must hash to the `dh` claim. Returns `true` when the
/// binding holds (or is not applicable).
pub fn check_device_binding(token: &VerifiedToken, presented_device_id: Option<&str>) -> bool {
    match &token.claims.dh {
        None => true, // kiosk: no binding to check
        Some(expected) => match presented_device_id {
            None => false, // binding expected but no device presented
            Some(presented) => hash_device(presented) == *expected,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "test-secret-key-0123456789abcdef0123"; // 32+ bytes

    fn ring() -> Vec<KeyEntry> {
        parse_key_ring(&format!("auth-v1:{SECRET}")).unwrap()
    }

    #[test]
    fn valid_token_verifies() {
        let r = ring();
        let tok = sign_access_token(
            "auth-v1",
            SECRET.as_bytes(),
            "u1",
            "operator",
            Some("dev-1"),
            3600,
            1000,
        )
        .unwrap();
        let v = verify_access_token(&tok, &r, 1500).unwrap();
        assert_eq!(v.user_id(), "u1");
        assert_eq!(v.role(), "operator");
        assert!(v.has_device_binding());
    }

    #[test]
    fn device_binding_matches_only_correct_device() {
        let r = ring();
        let tok = sign_access_token(
            "auth-v1",
            SECRET.as_bytes(),
            "u1",
            "operator",
            Some("dev-1"),
            3600,
            1000,
        )
        .unwrap();
        let v = verify_access_token(&tok, &r, 1500).unwrap();
        assert!(check_device_binding(&v, Some("dev-1")));
        assert!(!check_device_binding(&v, Some("dev-2"))); // wrong device
        assert!(!check_device_binding(&v, None)); // no device presented
    }

    #[test]
    fn kiosk_token_has_no_binding() {
        let r = ring();
        let tok = sign_access_token(
            "auth-v1",
            SECRET.as_bytes(),
            "u1",
            "operator",
            None,
            3600,
            1000,
        )
        .unwrap();
        let v = verify_access_token(&tok, &r, 1500).unwrap();
        assert!(!v.has_device_binding());
        assert!(check_device_binding(&v, None)); // kiosk: skip
    }

    #[test]
    fn expired_token_rejected() {
        let r = ring();
        let tok = sign_access_token(
            "auth-v1",
            SECRET.as_bytes(),
            "u1",
            "operator",
            None,
            100,
            1000,
        )
        .unwrap();
        // now is past exp (1100)
        assert!(verify_access_token(&tok, &r, 1200).is_err());
    }

    #[test]
    fn wrong_secret_rejected() {
        let bad = parse_key_ring("evil:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").unwrap();
        let good = ring();
        let tok = sign_access_token(
            "auth-v1",
            SECRET.as_bytes(),
            "u1",
            "operator",
            None,
            3600,
            1000,
        )
        .unwrap();
        assert!(verify_access_token(&tok, &bad, 1500).is_err());
        // sanity: good ring still verifies
        assert!(verify_access_token(&tok, &good, 1500).is_ok());
    }

    #[test]
    fn refresh_used_as_access_rejected() {
        // Forge an access-class mismatch: sign with token_type "refresh".
        let mut claims = AccessTokenClaims {
            sub: "u1".into(),
            role: Some("operator".into()),
            id: Some("u1".into()),
            account_status: None,
            token_type: Some("refresh".into()),
            dh: None,
            jti: None,
            exp: 2000,
            iat: None,
        };
        let _ = &mut claims;
        let hs = Header::new(jsonwebtoken::Algorithm::HS256);
        let enc = EncodingKey::from_secret(SECRET.as_bytes());
        let tok = jsonwebtoken::encode(&hs, &claims, &enc).unwrap();
        let r = ring();
        assert!(verify_access_token(&tok, &r, 1500).is_err()); // token-confusion blocked
    }

    #[test]
    fn key_ring_requires_min_secret_length() {
        assert!(parse_key_ring("k:short").is_err()); // <32 bytes
        assert!(parse_key_ring(&format!("k:{SECRET}")).is_ok());
    }
}
