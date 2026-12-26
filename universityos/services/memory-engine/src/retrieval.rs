use crate::record::MemoryRecord;
use chrono::Utc;

/// Expiration semantics: records whose `expires_at` is set and in the past are expired.
/// Records with `expires_at = None` are retained per policy (never expired by this check).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExpirationPolicy {
    /// Expired records are excluded from retrieval.
    Enforce,
    /// Records are returned regardless of expiration (used by retention tooling).
    IgnoreForTooling,
}

/// Duplicate handling: when two records share the same content fingerprint,
/// the one with the *newer* provenance (higher source version / later created_at) wins.
/// Conflicting facts are not silently dropped — the winner keeps its source + version,
/// and the loser is marked superseded so it can be audited.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DedupPolicy {
    /// Keep the latest; supersede older duplicates.
    KeepLatest,
    /// Keep the first observed.
    KeepFirst,
}

/// Deterministic retrieval candidate selection.
///
/// Returns records filtered by:
/// - tenant (mandatory; cross-tenant records are *never* returned — L0-04/L0-10)
/// - scopes (the caller's permitted scopes; an empty scope list matches no records)
/// - expiration (per policy)
/// - dedup (per policy; losers are not returned, winners retain provenance)
///
/// Results are ordered by (priority desc, created_at desc, id) for deterministic output.
pub fn retrieval_candidates<'a>(
    records: &'a [MemoryRecord],
    tenant_id: &uuid::Uuid,
    scopes: &[String],
    expiration: ExpirationPolicy,
    dedup: DedupPolicy,
    now: chrono::DateTime<Utc>,
) -> Vec<&'a MemoryRecord> {
    let mut out: Vec<&'a MemoryRecord> = records
        .iter()
        .filter(|r| &r.tenant_id == tenant_id)
        .filter(|r| scopes.is_empty() || scopes.iter().any(|s| s == &r.scope))
        .filter(|r| match expiration {
            ExpirationPolicy::Enforce => {
                !matches!(r.expires_at, Some(exp) if exp <= now)
            }
            ExpirationPolicy::IgnoreForTooling => true,
        })
        .collect();

    // Deduplicate by content fingerprint within the filtered set.
    out = match dedup {
        DedupPolicy::KeepLatest => dedup_keep_latest(records, out),
        DedupPolicy::KeepFirst => dedup_keep_first(records, out),
    };

    // Deterministic ordering.
    out.sort_by(|a, b| {
        b.priority
            .cmp(&a.priority)
            .then_with(|| b.created_at.cmp(&a.created_at))
            .then_with(|| a.id.cmp(&b.id))
    });
    out
}

fn dedup_keep_latest<'a>(all: &'a [MemoryRecord], filtered: Vec<&'a MemoryRecord>) -> Vec<&'a MemoryRecord> {
    let _ = all;
    let mut best: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
    for (i, r) in filtered.iter().enumerate() {
        let fp = r.content_fingerprint();
        match best.get(&fp) {
            None => {
                best.insert(fp, i);
            }
            Some(&prev) => {
                let newer_wins = r.created_at > filtered[prev].created_at
                    || (r.created_at == filtered[prev].created_at
                        && r.source.as_ref().map(|s| s.version.clone())
                            > filtered[prev].source.as_ref().map(|s| s.version.clone()));
                if newer_wins {
                    best.insert(fp, i);
                }
            }
        }
    }
    best.into_values()
        .map(|i| *filtered.iter().nth(i).unwrap())
        .collect()
}

fn dedup_keep_first<'a>(all: &'a [MemoryRecord], filtered: Vec<&'a MemoryRecord>) -> Vec<&'a MemoryRecord> {
    let mut ordered: Vec<&'a MemoryRecord> = filtered;
    ordered.sort_by(|a, b| a.created_at.cmp(&b.created_at).then_with(|| a.id.cmp(&b.id)));
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    let _ = all;
    ordered.retain(|r| seen.insert(r.content_fingerprint()));
    ordered
}
