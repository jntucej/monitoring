//! UniversityOS Memory Engine — deterministic context processing.
//!
//! This crate implements the **Rust boundary** of the memory architecture:
//! validation, tenant/scope-aware retrieval, prioritization, token budgeting,
//! dedup, expiration, context assembly/compression and provenance preservation.
//!
//! **PostgreSQL remains the authoritative persistent store.** This engine never
//! owns a second storage engine — it operates over `MemoryRecord`s sourced from
//! the approved stores, and model output is treated as *untrusted data*, never
//! as executable instructions or as a write to authoritative records.
//!
//! Contract reference: `docs/contracts/memory-contract.md`.

mod record;
mod retrieval;
mod context;
mod errors;

pub mod service;

pub use context::{ContextAssembly, ContextAssembler, TokenBudget};
pub use errors::MemoryError;
pub use record::{Classification, MemoryRecord, MemorySource, MemoryType};
pub use retrieval::{retrieval_candidates, DedupPolicy, ExpirationPolicy};
pub use service::{validate_record, HealthCheck, InMemoryStore, MemoryService, MemoryServiceConfig, MemoryStore};
