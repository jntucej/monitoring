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

/// Render a compact u128 back to canonical UUID text, so the JSON contract is
/// the same UUID string the TS BFF returns (`id` is a key the frontend uses in
/// PATCH/DELETE URLs — a raw 128-bit number would lose precision in JS).
pub fn u128_to_uuid(v: u128) -> String {
    let hex = format!("{v:032x}");
    format!(
        "{}-{}-{}-{}-{}",
        &hex[0..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..32]
    )
}

mod uuid_string {
    use serde::{Deserialize, Deserializer, Serializer};

    use super::{u128_to_uuid, uuid_to_u128};

    pub fn serialize<S>(value: &u128, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        serializer.serialize_str(&u128_to_uuid(*value))
    }

    pub fn deserialize<'de, D>(deserializer: D) -> Result<u128, D::Error>
    where
        D: Deserializer<'de>,
    {
        let raw = String::deserialize(deserializer)?;
        uuid_to_u128(&raw).ok_or_else(|| serde::de::Error::custom("invalid uuid"))
    }
}

/// A gate row, JSON-compatible with the TS `GateListRow`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Gate {
    #[serde(with = "uuid_string")]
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
    /// Live signal (operator session or a scan in the activity window). Derived,
    /// never stored; mirrors the TS `getAllGatesLive` isOnline field.
    #[serde(rename = "isOnline", default)]
    pub is_online: bool,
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
            is_online: false,
        };
        assert!(validate_gate(&g).is_err());
    }

    #[test]
    fn uuid_roundtrips() {
        let raw = "3f2b8c1e-9a4d-4e2f-8b7c-1d2e3f4a5b6c";
        let id = uuid_to_u128(raw).unwrap();
        assert_eq!(u128_to_uuid(id), raw);
        assert_eq!(u128_to_uuid(1), "00000000-0000-0000-0000-000000000001");
    }

    #[test]
    fn gate_serializes_id_as_uuid_string() {
        let g = Gate {
            id: uuid_to_u128("00000000-0000-0000-0000-000000000001").unwrap(),
            gate_code: "G1".into(),
            name: "Main".into(),
            location: "East".into(),
            gate_type: "main".into(),
            is_active: true,
            is_online: false,
        };
        let json = serde_json::to_value(&g).unwrap();
        assert_eq!(json["id"], "00000000-0000-0000-0000-000000000001");
        assert_eq!(json["gateCode"], "G1");
        assert_eq!(json["isActive"], true);
        let back: Gate = serde_json::from_value(json).unwrap();
        assert_eq!(back, g);
    }
}
