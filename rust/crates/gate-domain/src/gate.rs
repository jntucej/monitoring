//! Gate domain model. Mirrors the real `public.gates` schema
//! (database/schema.sql) + the TS `GateListRow` JSON shape
//! (src/server/repositories/gates/findAll.ts):
//!
//! ```json
//! { "id":"<uuid>","gateCode":"G1","name":"Main Gate","location":"East","type":"main","isActive":true }
//! ```

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Convert a UUID string to a compact u128 for stable, JSON-friendly ids.
pub fn uuid_to_u128(s: &str) -> Option<u128> {
    let hex: String = s.chars().filter(|c| *c != '-').collect();
    u128::from_str_radix(&hex, 16).ok()
}

/// A gate row, JSON-compatible with the TS `GateListRow`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Gate {
    pub id: u128,
    #[serde(rename = "gateCode")]
    pub gate_code: String,
    #[serde(rename = "name")]
    pub name: String,
    #[serde(rename = "location")]
    pub location: String,
    #[serde(rename = "type")]
    pub gate_type: String,
    #[serde(rename = "isActive")]
    pub is_active: bool,
}

/// Validate a gate row's invariants (used before persisting).
pub fn validate_gate(g: &Gate) -> Result<(), DomainError> {
    if g.name.is_empty() {
        return Err(DomainError::Invariant("gate name must be non-empty".into()));
    }
    if g.gate_code.is_empty() {
        return Err(DomainError::Invariant("gate code must be non-empty".into()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uuid_to_compact_id() {
        assert_eq!(
            uuid_to_u128("00000000-0000-0000-0000-000000000001"),
            Some(1)
        );
        assert_eq!(
            uuid_to_u128("00000000-0000-0000-0000-0000000000ff"),
            Some(255)
        );
        assert_eq!(uuid_to_u128("not-a-uuid"), None);
        // ff000000-0000-0000-0000-000000000000 -> 0xFF000000000000000000000000000000
        assert_eq!(
            uuid_to_u128("ff000000-0000-0000-0000-000000000000"),
            Some(0xFF00_0000_0000_0000_0000_0000_0000_0000u128)
        );
    }

    #[test]
    fn validate_rejects_empty_name() {
        let g = Gate {
            id: 1,
            gate_code: "G1".into(),
            name: "".into(),
            location: "East".into(),
            gate_type: "main".into(),
            is_active: true,
        };
        assert!(validate_gate(&g).is_err());
    }
}
