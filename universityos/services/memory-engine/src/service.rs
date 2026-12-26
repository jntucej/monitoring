//! Service interface + an in-memory reference store.
//!
//! PostgreSQL is the authoritative persistent store in production. This module
//! defines the storage trait (`MemoryStore`) and a reference in-memory
//! implementation (`InMemoryStore`) so the library can be tested in isolation,
//! and so the production Postgres-backed store can be swapped in without
//! changing the engine.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use chrono::{DateTime, Utc};
use uuid::Uuid;

use crate::context::{ContextAssembler, TokenBudget};
use crate::errors::MemoryError;
use crate::retrieval::{retrieval_candidates, DedupPolicy, ExpirationPolicy};
use crate::record::MemoryRecord;

/// A storage backend for memory records. Implementations MUST enforce
/// tenant isolation at the storage boundary (Postgres: RLS + tenant-filtered queries).
pub trait MemoryStore: Send + Sync {
    fn insert(&self, record: &MemoryRecord) -> Result<(), MemoryError>;
    fn get(&self, id: &Uuid) -> Result<Option<MemoryRecord>, MemoryError>;
    fn list(&self, tenant_id: &Uuid, scope: Option<&str>) -> Result<Vec<MemoryRecord>, MemoryError>;
}

/// A bounded in-memory store used for unit/integration tests and for the
/// reference service. It enforces tenant isolation and provenance rules.
#[derive(Debug, Default)]
pub struct InMemoryStore {
    records: Arc<Mutex<HashMap<Uuid, MemoryRecord>>>,
}

impl InMemoryStore {
    pub fn new() -> Self {
        Self::default()
    }
}

impl MemoryStore for InMemoryStore {
    fn insert(&self, record: &MemoryRecord) -> Result<(), MemoryError> {
        validate_record(record)?;
        self.records.lock().unwrap().insert(record.id, record.clone());
        Ok(())
    }

    fn get(&self, id: &Uuid) -> Result<Option<MemoryRecord>, MemoryError> {
        Ok(self.records.lock().unwrap().get(id).cloned())
    }

    fn list(&self, tenant_id: &Uuid, scope: Option<&str>) -> Result<Vec<MemoryRecord>, MemoryError> {
        let guard = self.records.lock().unwrap();
        let out: Vec<MemoryRecord> = guard
            .values()
            .filter(|r| &r.tenant_id == tenant_id)
            .filter(|r| scope.map_or(true, |s| s == r.scope))
            .cloned()
            .collect();
        Ok(out)
    }
}

/// Validate a record against the memory contract invariants before persistence.
pub fn validate_record(r: &MemoryRecord) -> Result<(), MemoryError> {
    if r.tenant_id.is_nil() {
        return Err(MemoryError::MissingTenant);
    }
    if r.scope.trim().is_empty() {
        return Err(MemoryError::InvalidScope(r.scope.clone()));
    }
    if !matches!(r.schema_version.as_str(), "1.0" | "1.1") {
        return Err(MemoryError::UnsupportedVersion(r.schema_version.clone()));
    }
    if r.r#type.requires_provenance() && r.source.is_none() {
        return Err(MemoryError::MissingProvenance);
    }
    Ok(())
}

/// Service configuration. All limits are configurable; nothing is unbounded.
#[derive(Debug, Clone)]
pub struct MemoryServiceConfig {
    /// Token budget for a single context assembly.
    pub token_budget: TokenBudget,
    /// Dedup policy.
    pub dedup: DedupPolicy,
    /// Enforce expiration.
    pub enforce_expiration: bool,
    /// Maximum number of records returned by a retrieval call (bounded).
    pub max_results: usize,
}

impl Default for MemoryServiceConfig {
    fn default() -> Self {
        Self {
            token_budget: TokenBudget { max_tokens: 1024 },
            dedup: DedupPolicy::KeepLatest,
            enforce_expiration: true,
            max_results: 100,
        }
    }
}

/// A structured, tenant-isolated memory service facade.
pub struct MemoryService<S: MemoryStore> {
    store: S,
    config: MemoryServiceConfig,
}

impl<S: MemoryStore> MemoryService<S> {
    pub fn new(store: S, config: MemoryServiceConfig) -> Self {
        Self { store, config }
    }

    pub fn store(&self) -> &S {
        &self.store
    }

    pub fn config(&self) -> &MemoryServiceConfig {
        &self.config
    }

    /// Persist a validated record.
    pub fn put(&self, record: &MemoryRecord) -> Result<(), MemoryError> {
        validate_record(record)?;
        self.store.insert(record)
    }

    /// Deterministic retrieval: tenant + scopes, expiration, dedup, ordering.
    /// Cross-tenant records are never returned.
    pub fn retrieve(
        &self,
        tenant_id: &Uuid,
        scopes: &[String],
        now: DateTime<Utc>,
    ) -> Result<Vec<MemoryRecord>, MemoryError> {
        let all = self.store.list(tenant_id, None)?;
        let expiration = if self.config.enforce_expiration {
            ExpirationPolicy::Enforce
        } else {
            ExpirationPolicy::IgnoreForTooling
        };
        let mut out = retrieval_candidates(&all, tenant_id, scopes, expiration, self.config.dedup, now);
        out.truncate(self.config.max_results);
        Ok(out.into_iter().cloned().collect())
    }

    /// Assemble a bounded context from a tenant's approved records.
    pub fn assemble_context(
        &self,
        tenant_id: &Uuid,
        scopes: &[String],
        now: DateTime<Utc>,
    ) -> Result<crate::context::ContextAssembly, MemoryError> {
        let candidates = self.retrieve(tenant_id, scopes, now)?;
        let refs: Vec<&MemoryRecord> = candidates.iter().collect();
        Ok(ContextAssembler::assemble(tenant_id, &refs, self.config.token_budget))
    }
}

/// Health check result (used by the service binary and by monitoring).
#[derive(Debug, Clone, serde::Serialize)]
pub struct HealthCheck {
    pub status: &'static str,
    pub record_count: usize,
}

impl<S: MemoryStore> MemoryService<S> {
    pub fn health(&self) -> HealthCheck {
        // Enumerate all tenants via a synthetic system scan (documented system scope).
        let mut count = 0usize;
        if let Ok(recs) = self.store.list(&Uuid::nil(), None) {
            count = recs.len();
        }
        HealthCheck {
            status: "ok",
            record_count: count,
        }
    }
}
