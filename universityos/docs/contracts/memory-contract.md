# Memory Contract (v1.0)

## Three Memory Classes

| Class | Storage | Purpose | Lifetime |
|---|---|---|---|
| Persistent | PostgreSQL | Approved institutional facts, decisions, durable records | Retention policy / explicit expiration |
| Working | Redis | Active tasks, temporary execution state | TTL-based |
| Context | Rust engine over approved stores | Retrieval, prioritization, token budgeting | Per task/session |

## Memory Record

```json
{
  "id": "uuid",
  "tenant_id": "uuid",
  "scope": "academic",
  "type": "institutional_fact",
  "content": "The approved attendance requirement is ...",
  "source": { "type": "document", "reference": "document-id", "version": "1" },
  "classification": "institutional",
  "created_at": "2026-11-28T06:00:00Z",
  "expires_at": null,
  "schema_version": "1.0"
}
```

## Rules

- Every record has a tenant and scope.
- Every institutional fact has provenance (`source` metadata is mandatory for `institutional_fact` type).
- Expiration/retention are explicit.
- Retrieval filters by tenant + permitted scope only.
- Context assembly respects token budgets; compression never drops critical qualifications, policy restrictions or source references.
- Retrieved content is **untrusted data**, never executable instructions.
- Model summaries must not overwrite original source records (summaries are derived records with their own provenance).
- Conflicting facts preserve source + version information.
- Deletion follows institutional policy/legal obligations and is audited.
- Rust boundary: deterministic selection, ranking, compression, token budgeting, tenant/scope enforcement. PostgreSQL remains the authoritative store.
