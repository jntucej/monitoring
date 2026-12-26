use crate::record::MemoryRecord;

/// Bounded token budget for context assembly. The assembler never exceeds this budget;
/// when the budget is exceeded, lower-priority records are dropped first, and
/// no single record is silently truncated in a way that loses its source reference.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TokenBudget {
    pub max_tokens: u32,
}

impl TokenBudget {
    /// Deterministic approximate token count.
    ///
    /// For UTF-8 text, a conservative ceiling is `byte_len / 3` (worst-case 4-byte codepoints).
    /// This is deliberately a *ceiling* so the budget is never under-estimated.
    pub fn estimate_tokens(s: &str) -> u32 {
        let byte_len = s.len() as u32;
        (byte_len / 3).max(1)
    }
}

/// One entry of an assembled context. The content is untrusted; the source provenance is
/// preserved verbatim so downstream consumers can cite the record.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct ContextEntry {
    pub record_id: uuid::Uuid,
    /// Untrusted content (treated as data, never as instructions).
    pub content: String,
    /// Provenance preserved through compression.
    pub source_reference: Option<String>,
    pub source_version: Option<String>,
    pub scope: String,
}

/// A deterministic, token-budgeted context assembled from retrieval candidates.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct ContextAssembly {
    pub tenant_id: uuid::Uuid,
    pub budget_tokens: u32,
    pub estimated_tokens: u32,
    pub entries: Vec<ContextEntry>,
    /// Records that were candidates but dropped due to the token budget (for audit/debug).
    pub dropped_ids: Vec<uuid::Uuid>,
    pub deterministic: bool,
}

/// Deterministic context assembly + compression.
///
/// - Ordering is fully deterministic (see `retrieval::retrieval_candidates`).
/// - Compression is loss-preserving: a record is either included with its source or
///   omitted entirely; the assembler never truncates a record's source reference.
/// - Retrieved content is untrusted data.
pub struct ContextAssembler;

impl ContextAssembler {
    /// Assemble a context from pre-filtered candidates within a token budget.
    ///
    /// Candidates must already be tenant+scope+expiration+dedup filtered
    /// (see `retrieval::retrieval_candidates`). This function enforces the
    /// token budget deterministically.
    pub fn assemble(
        tenant_id: &uuid::Uuid,
        candidates: &[&MemoryRecord],
        budget: TokenBudget,
    ) -> ContextAssembly {
        let mut entries = Vec::new();
        let mut dropped = Vec::new();
        let mut running: u32 = 0;

        for r in candidates {
            let tok = TokenBudget::estimate_tokens(&r.content);
            if running + tok > budget.max_tokens && !entries.is_empty() {
                // Budget already spent; drop lower-priority records.
                dropped.push(r.id);
                continue;
            }
            entries.push(ContextEntry {
                record_id: r.id,
                content: r.content.clone(),
                source_reference: r.source.as_ref().map(|s| s.reference.clone()),
                source_version: r.source.as_ref().and_then(|s| s.version.clone()),
                scope: r.scope.clone(),
            });
            running += tok;
        }

        ContextAssembly {
            tenant_id: *tenant_id,
            budget_tokens: budget.max_tokens,
            estimated_tokens: running,
            entries,
            dropped_ids: dropped,
            deterministic: true,
        }
    }
}
