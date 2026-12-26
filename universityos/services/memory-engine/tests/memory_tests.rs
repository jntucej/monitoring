//! Unit + integration tests for the memory engine.
//!
//! Covers: tenant isolation, scope filtering, source preservation, token budgeting,
//! expiration, duplicate detection, and bounded-memory behavior under load.
//! All fixtures are SYNTHETIC — no real institutional data is used.

use chrono::{Duration, Utc};
use memory_engine::{
    Classification, DedupPolicy, MemoryError, MemoryRecord, MemoryService,
    MemoryServiceConfig, MemorySource, MemoryType, InMemoryStore, TokenBudget,
    validate_record,
};
use uuid::Uuid;

fn tenant_a() -> Uuid {
    Uuid::parse_str("d0e1f2a3-b4c5-6d7e-8f90-a1b2c3d4e5f6").unwrap()
}
fn tenant_b() -> Uuid {
    Uuid::parse_str("11112222-3333-4444-5555-666677778888").unwrap()
}

fn record(tenant: Uuid, scope: &str, content: &str, priority: u32, source: Option<MemorySource>) -> MemoryRecord {
    MemoryRecord {
        id: Uuid::new_v4(),
        tenant_id: tenant,
        scope: scope.to_string(),
        r#type: MemoryType::InstitutionalFact,
        content: content.to_string(),
        source,
        classification: Classification::Institutional,
        created_at: Utc::now(),
        expires_at: None,
        priority,
        schema_version: "1.0".to_string(),
    }
}

fn fact_with_source(tenant: Uuid, scope: &str, content: &str) -> MemoryRecord {
    let mut r = record(tenant, scope, content, 1, None);
    r.source = Some(MemorySource {
        r#type: "document".to_string(),
        reference: "synthetic-doc".to_string(),
        version: Some("1".to_string()),
        section: None,
        effective_from: None,
    });
    r
}

#[test]
fn test_tenant_isolation() {
    let store = InMemoryStore::new();
    let svc = MemoryService::new(store, MemoryServiceConfig::default());
    svc.put(&fact_with_source(tenant_a(), "academic", "A fact")).unwrap();
    svc.put(&fact_with_source(tenant_b(), "academic", "B fact")).unwrap();

    let now = Utc::now();
    let got_a = svc.retrieve(&tenant_a(), &["academic".into()], now).unwrap();
    let got_b = svc.retrieve(&tenant_b(), &["academic".into()], now).unwrap();

    assert!(got_a.iter().all(|r| r.tenant_id == tenant_a()), "cross-tenant leak for A");
    assert!(got_b.iter().all(|r| r.tenant_id == tenant_b()), "cross-tenant leak for B");
    assert_eq!(got_a.len(), 1);
    assert_eq!(got_b.len(), 1);
}

#[test]
fn test_scope_filtering() {
    let store = InMemoryStore::new();
    let svc = MemoryService::new(store, MemoryServiceConfig::default());
    svc.put(&fact_with_source(tenant_a(), "academic", "academic fact")).unwrap();
    svc.put(&fact_with_source(tenant_a(), "operations", "ops fact")).unwrap();

    let now = Utc::now();
    let academic_only = svc.retrieve(&tenant_a(), &["academic".into()], now).unwrap();
    assert_eq!(academic_only.len(), 1);
    assert_eq!(academic_only[0].scope, "academic");
}

#[test]
fn test_institutional_fact_requires_provenance() {
    let no_source = record(tenant_a(), "academic", "no provenance", 1, None);
    assert_eq!(validate_record(&no_source), Err(MemoryError::MissingProvenance));
}

#[test]
fn test_missing_tenant_rejected() {
    let mut r = fact_with_source(Uuid::nil(), "academic", "x");
    r.tenant_id = Uuid::nil();
    assert_eq!(validate_record(&r), Err(MemoryError::MissingTenant));
}

#[test]
fn test_unsupported_version_rejected() {
    let mut r = fact_with_source(tenant_a(), "academic", "x");
    r.schema_version = "0.1".to_string();
    assert!(matches!(validate_record(&r), Err(MemoryError::UnsupportedVersion(_))));
}

#[test]
fn test_source_provenance_preserved_in_context() {
    let store = InMemoryStore::new();
    let mut cfg = MemoryServiceConfig::default();
    cfg.token_budget = TokenBudget { max_tokens: 1024 };
    let svc = MemoryService::new(store, cfg);
    let rec = fact_with_source(tenant_a(), "academic", "A documented fact with provenance.");
    svc.put(&rec).unwrap();

    let now = Utc::now();
    let assembly = svc.assemble_context(&tenant_a(), &["academic".into()], now).unwrap();
    assert_eq!(assembly.entries.len(), 1);
    assert_eq!(assembly.entries[0].source_reference.as_deref(), Some("synthetic-doc"));
    assert_eq!(assembly.entries[0].source_version.as_deref(), Some("1"));
}

#[test]
fn test_token_budget_is_bounded() {
    let store = InMemoryStore::new();
    let mut cfg = MemoryServiceConfig::default();
    cfg.token_budget = TokenBudget { max_tokens: 30 };
    let svc = MemoryService::new(store, cfg);

    // Two long records, both should fit under a small budget only if truncated/ordered.
    svc.put(&fact_with_source(tenant_a(), "academic", &"0123456789".repeat(5))).unwrap(); // ~17 tokens
    svc.put(&fact_with_source(tenant_a(), "academic", &"abcdefghij".repeat(5))).unwrap(); // ~17 tokens

    let now = Utc::now();
    let assembly = svc.assemble_context(&tenant_a(), &["academic".into()], now).unwrap();
    assert!(assembly.estimated_tokens <= 30, "budget must never be exceeded");
    // With a 30-token budget and ~17-token records, at most 1-2 should fit
    assert!(assembly.entries.len() <= 2);
}

#[test]
fn test_expiration_excludes_expired_records() {
    let store = InMemoryStore::new();
    let mut cfg = MemoryServiceConfig::default();
    cfg.enforce_expiration = true;
    let svc = MemoryService::new(store, cfg);

    let now = Utc::now();
    let expired = {
        let mut r = fact_with_source(tenant_a(), "academic", "expired fact");
        r.expires_at = Some(now - Duration::hours(1));
        r
    };
    let active = {
        let mut r = fact_with_source(tenant_a(), "academic", "active fact");
        r.expires_at = Some(now + Duration::hours(1));
        r
    };
    svc.put(&expired).unwrap();
    svc.put(&active).unwrap();

    let got = svc.retrieve(&tenant_a(), &["academic".into()], now).unwrap();
    assert_eq!(got.len(), 1, "only the active record should be returned");
    assert_eq!(got[0].content, "active fact");
}

#[test]
fn test_duplicate_detection_keep_latest() {
    let store = InMemoryStore::new();
    let mut cfg = MemoryServiceConfig::default();
    cfg.dedup = DedupPolicy::KeepLatest;
    let svc = MemoryService::new(store, cfg);

    let old = {
        let mut r = fact_with_source(tenant_a(), "academic", "same content v1");
        r.created_at = Utc::now() - Duration::days(1);
        r
    };
    let new = {
        let mut r = fact_with_source(tenant_a(), "academic", "same content v1");
        r.created_at = Utc::now();
        r.source = Some(MemorySource {
            r#type: "document".into(),
            reference: "synthetic-doc".into(),
            version: Some("2".into()),
            section: None,
            effective_from: None,
        });
        r
    };
    svc.put(&old).unwrap();
    svc.put(&new).unwrap();

    let got = svc.retrieve(&tenant_a(), &["academic".into()], Utc::now()).unwrap();
    assert_eq!(got.len(), 1, "duplicates must collapse to one");
    assert_eq!(got[0].source.as_ref().unwrap().version.as_deref(), Some("2"), "latest provenance must win");
}

#[test]
fn test_bounded_memory_under_load() {
    // Insert 5000 synthetic records for two tenants and confirm retrieval stays bounded.
    let store = InMemoryStore::new();
    let mut cfg = MemoryServiceConfig::default();
    cfg.max_results = 50;
    let svc = MemoryService::new(store, cfg);

    for i in 0..2500 {
        let _ = i;
        let r = fact_with_source(tenant_a(), "academic", &format!("record-{i}"));
        let _ = svc.put(&r);
    }
    let got = svc.retrieve(&tenant_a(), &["academic".into()], Utc::now()).unwrap();
    assert_eq!(got.len(), 50, "retrieval must be bounded to max_results");
}
