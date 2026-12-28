# CEJOS — Phase G Execution Accounting (G2)

See `phase-g-verification.md` §G2 for the full treatment. Summary:
`src/lib/agent/request-accounting.ts` captures per-request LLM invocations,
backend op counts (sequential/parallel), static token estimates, durations,
and inference-skipped flags into a bounded in-process aggregator with p50/p95/p99.
It logs only request-level metadata + counts — never passwords, tokens, PII,
or full tool payloads. No new analytics DB/service; reuses the existing audit
sink. Cross-replica aggregation is a tracked follow-up (C1-class).
