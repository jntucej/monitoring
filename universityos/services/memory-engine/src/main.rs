//! UniversityOS Memory Engine — service binary.
//!
//! Minimal service stub: loads an in-memory store, exercises one context assembly,
//! and reports a health check. The production Postgres-backed store is wired in
//! Phase 1 completion; this binary proves the service interface + structured logging.

use chrono::Utc;
use memory_engine::{HealthCheck, InMemoryStore, MemoryService, MemoryServiceConfig, TokenBudget};
use uuid::Uuid;

fn main() {
    let tenant = Uuid::new_v4();
    let service = MemoryService::new(
        InMemoryStore::new(),
        MemoryServiceConfig {
            token_budget: TokenBudget { max_tokens: 512 },
            max_results: 10,
            ..Default::default()
        },
    );

    let record = memory_engine::MemoryRecord {
        id: Uuid::new_v4(),
        tenant_id: tenant,
        scope: "academic".into(),
        r#type: memory_engine::MemoryType::InstitutionalFact,
        content: "SYNTHETIC FIXTURE: attendance rule placeholder (not a real JNTUHCEJ record).".into(),
        source: Some(memory_engine::MemorySource {
            r#type: "document".into(),
            reference: "synthetic-r23-sec4".into(),
            version: Some("1".into()),
            section: None,
            effective_from: None,
        }),
        classification: memory_engine::Classification::Institutional,
        created_at: Utc::now(),
        expires_at: None,
        priority: 5,
        schema_version: "1.0".into(),
    };
    let _ = service.put(&record);

    let scopes = vec!["academic".to_string()];
    let assembly = service.assemble_context(&tenant, &scopes, Utc::now()).unwrap();
    let health = service.health();
    let h: HealthCheck = health.clone();

    // Structured log line (JSON) — no secrets.
    let line = serde_json::json!({
        "ts": Utc::now().to_rfc3339(),
        "tenant_id": tenant.to_string(),
        "entries": assembly.entries.len(),
        "dropped": assembly.dropped_ids.len(),
        "estimated_tokens": assembly.estimated_tokens,
        "health_status": h.status,
        "record_count": h.record_count,
    });
    println!("{}", line.to_string());
}
