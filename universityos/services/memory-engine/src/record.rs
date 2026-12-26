use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// The type of a memory record (per the memory contract).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MemoryType {
    InstitutionalFact,
    Decision,
    UserPreference,
    Episodic,
    DerivedSummary,
    OperationalState,
}

impl MemoryType {
    /// Institutional facts require source provenance (L0-09).
    pub fn requires_provenance(self) -> bool {
        matches!(self, MemoryType::InstitutionalFact)
    }
}

/// Data classification (drives handling rules, not authorization).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Classification {
    Public,
    Internal,
    Institutional,
    Confidential,
    Restricted,
}

/// Provenance of a memory record. Mandatory for `InstitutionalFact`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MemorySource {
    /// How the fact was produced: `document` | `system` | `decision` | `model_summary` | `manual`.
    pub r#type: String,
    /// Reference to the source document or record (a stable ID, not a sequential DB id).
    pub reference: String,
    /// Version of the source (regulations can be superseded; the version is preserved).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
    /// Optional section locator within the source.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub section: Option<String>,
    /// Effective date of the source, when known.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub effective_from: Option<DateTime<Utc>>,
}

/// A persistent memory record.
///
/// Invariants:
/// - Every record has a tenant and a scope (L0-04 / L0-10).
/// - Institutional facts carry provenance (L0-09).
/// - Expiration/retention is explicit (`expires_at` may be `None` = retained by policy).
/// - Content is **untrusted data**, never executable instructions.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MemoryRecord {
    pub id: Uuid,
    pub tenant_id: Uuid,
    pub scope: String,
    pub r#type: MemoryType,
    /// Untrusted content. Treated as data, never as instructions.
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<MemorySource>,
    pub classification: Classification,
    pub created_at: DateTime<Utc>,
    /// Explicit retention. `None` = retained per institutional policy.
    pub expires_at: Option<DateTime<Utc>>,
    /// Content priority for context prioritization (higher wins on ties).
    #[serde(default = "default_priority")]
    pub priority: u32,
    #[serde(default = "default_schema_version")]
    pub schema_version: String,
}

fn default_priority() -> u32 {
    0
}

fn default_schema_version() -> String {
    "1.0".to_string()
}

impl MemoryRecord {
/// Content-hash key used for duplicate detection.
///
/// Two records with the same scope + type + content are considered
/// duplicates even if their source version differs (version differences
/// are tracked for provenance, not for identity). This is the contract:
/// "duplicate memory detection" + "conflicting facts preserve source and
/// version information" — the winner is the one with the newer
/// source version / created_at, and the loser is marked superseded.
pub fn content_fingerprint(&self) -> String {
    use std::hash::{Hash, Hasher};
    use std::collections::hash_map::DefaultHasher;
    let mut h = DefaultHasher::new();
    self.scope.hash(&mut h);
    match self.r#type {
        MemoryType::InstitutionalFact => "institutional_fact".hash(&mut h),
        MemoryType::Decision => "decision".hash(&mut h),
        MemoryType::UserPreference => "user_preference".hash(&mut h),
        MemoryType::Episodic => "episodic".hash(&mut h),
        MemoryType::DerivedSummary => "derived_summary".hash(&mut h),
        MemoryType::OperationalState => "operational_state".hash(&mut h),
    }
    self.content.hash(&mut h);
    format!("{:016x}", h.finish())
}
}
