# Open Questions (blocking the Product Onboarding & Handover Engine)

Re-classification note: most modules are now VERIFIED against concrete data models. The items below are the genuinely open sub-surfaces (scope limitations) plus the one module with no backing data model at all (M19).

## Genuinely absent (no data model found — recorded after searching all paths)
1. **M19 License & Entitlement Manager** — no license/entitlement/feature-gating/subscription/plan-tier tables or config in any of the 430 migrations; only env feature flags (`ENABLE_MOCK_ANALYTICS`, `ENABLE_MOCK_ANALYTICS`, `ALLOW_DEMO_ANALYTICS`, `NEXT_PUBLIC_ALLOW_MOCK_WS`). This is the only module with no concrete backing.
   - searched: `grep -ril 'entitlement\|license_\|feature_gate\|subscription\|plan_tier' database/migrations src/lib` → none.

## Scope limitations (data model exists; one sub-surface absent — recorded, not blocking facts)
2. **M3 multi-institution self-registration UI** — single-tenant product; `tenants`/settings bring-up verified. No "add institution" flow.
3. **M12 named UAT sign-off enum** — no `Accepted / Accepted-with-conditions / Rejected` field; import_batch + complaint state machines verified as acceptance seed.
4. **M14 L0–L3 support levels** — repo uses `priority` + `SEV-1..4` + `escalation_contacts` ladder + `complaint_sla_rules`, not L0–L3.
5. **M18 structured feature-request register** — `complaint_feedback` + `campus_feedback_reports` + complaint lifecycle verified; a separate suggestion/feature-request capture with status is absent.
6. **M20 product EOL / renewal / tenant-vacation** — `retention_policies` + `retention-cold-archive` + `registration_retention_copies` + role-retirement precedent verified; no product-level EOL or renewal cycle (live single tenant).

## Cross-cutting open items
7. **No OpenAPI/GraphQL contract spec in this repo** → integration "API contract version" field is not versioned; contracts are code + Zod. (external `packages/contracts` belongs to the external UniversityOS, not this repo.)
8. **No staging environment** — production-only deploy; pre-handover verification must happen on prod or a new target.
9. **DLQ storage location + replay ownership** — outbox/DLQ reuse confirmed; DLQ location + who replays is an open decision (`integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §5).
10. **Release dates / supported-combination compatibility** — 0 git tags; no release-notes or compatibility matrix.
11. **Ollama/LLM path BROKEN on server** (stale bind alias; llm-proxy → removed port) — blocks any LLM-backed enablement feature (RAG/M1-M3).
12. **Named support-contacts register** — channels known (`escalation_contacts`, `CAMPUS_SECURITY_PHONE`, telegram/sms/email); human names are PII, not in repo.
