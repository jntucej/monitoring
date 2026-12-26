use thiserror::Error;

#[derive(Debug, Error, PartialEq)]
pub enum MemoryError {
    #[error("institutional fact missing provenance (source is required)")]
    MissingProvenance,
    #[error("tenant_id required on all memory records")]
    MissingTenant,
    #[error("invalid scope: {0}")]
    InvalidScope(String),
    #[error("unsupported schema version: {0}")]
    UnsupportedVersion(String),
}
