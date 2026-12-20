# Product-Discovery Open Questions (SYNC REFERENCE — from 12-gaps.zip)

> **Provenance:** synced 2026-12-18 from the Tailscale-delivered
> `12-gaps.zip` (`/root/.hermes/cache/scratch/12-gaps/`). This is the
> **product / module discovery** stream (M1–M20), distinct from the
> **role & permission** stream in `product-delivery-roles/07-gaps/`. Kept as
> a read-only reference so the two are not conflated. The role-side open
> questions were resolved by the 2026-12-18 role-model reconciliation; the
> consolidated role-scoped list is `docs/user-manuals/IMPLEMENTATION-GAPS.md`
> and `docs/user-manuals/DECISIONS-REQUIRED.md`.

## Genuinely absent (no data model — searched all paths)
1. **M19 License & Entitlement Manager** — no license/entitlement/feature-gating/
   subscription/plan-tier tables or config in any of the 430 migrations; only env
   feature flags (`ENABLE_MOCK_ANALYTICS`, `ALLOW_DEMO_ANALYTICS`,
   `NEXT_PUBLIC_ALLOW_MOCK_WS`). The only module with no concrete backing.

## Scope limitations (data model exists; one sub-surface absent — recorded, not blocking)
2. **M3 multi-institution self-registration UI** — single-tenant; `tenants`/settings
   bring-up verified. No "add institution" flow.
3. **M12 named UAT sign-off enum** — no `Accepted/Accepted-with-conditions/Rejected`
   field; import_batch + complaint state machines verified as acceptance seed.
4. **M14 L0–L3 support levels** — repo uses `priority` + `SEV-1..4` +
   `escalation_contacts` ladder + `complaint_sla_rules`, not L0–L3.
5. **M18 structured feature-request register** — `complaint_feedback` +
   `campus_feedback_reports` verified; a separate suggestion/feature-request
   capture with status is absent.
6. **M20 product EOL / renewal / tenant-vacation** — `retention_policies` +
   cold-archive + registration retention verified; no product-level EOL cycle
   (live single tenant).

## Cross-cutting open items
7. No OpenAPI/GraphQL contract spec in this repo (external `packages/contracts`
   belongs to UniversityOS).
8. No staging environment — production-only deploy.
9. DLQ storage location + replay ownership is an open decision.
10. Release dates / supported-combination compatibility — 0 git tags; no
    release-notes or compatibility matrix.
11. **Ollama/LLM path BROKEN on server** (stale bind alias; llm-proxy → removed
    port) — blocks any LLM-backed enablement feature (RAG/M1–M3).
12. Named support-contacts register — channels known (`escalation_contacts`,
    `CAMPUS_SECURITY_PHONE`, telegram/sms/email); human names are PII, not in repo.
