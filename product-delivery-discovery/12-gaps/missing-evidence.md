# Missing Evidence — grouped by module

Re-classification note: only these sub-surfaces are genuinely absent (data model not present). Everything else is verified.

## Genuinely absent (searched, not found)
- **M19 License/Entitlement/feature-gating** — no `entitlement`/`license_`/`feature_gate`/`subscription`/`plan_tier` tables in any of 430 migrations; no entitlement gating in `src/lib`. Only env feature flags. **The one module with no data model.**

## Content-absent (data model present; authored content/UI absent — recorded, not blocking)
- **M3 multi-institution self-registration UI** — no register/institution-activation route in `src/app/**`; single tenant.
- **M7 self-service department CRUD UI** — `org_units`/`facilities`/`student_cohorts` data model present; no `/api/org/*` or department admin UI.
- **M9 single linear journey object with % -progress** — role home dashboards + completion fields present; no % -journey model.
- **M10 authored tutorials/demonstrations/exercises content library** — assignment/goal/achievement/knowledge data model present; no authored L&D content (`project-demonstration/` is capture-only).
- **M12 named UAT sign-off enum** — coverage matrix + readiness + import/complaint state machines present; no `Accepted/Conditional/Rejected` field.
- **M14 L0–L3 levels + prose support-SLA doc** — complaint SLA/escalation present; no L0–L3 scheme, no named SLA-terms document.
- **M18 structured feature-request register** — complaint/campus feedback present; no separate feature-request capture with status.
- **M20 product EOL/renewal/tenant-vacation** — retention/cold-archive present; no product-level EOL cycle.
- **Named support-contacts register** — channel architecture present; human names PII, not committed.

## Not in this repo (lives elsewhere)
- **OpenAPI/Swagger/GraphQL spec** — no contract-versioning spec here (external UniversityOS `packages/contracts`).
- **Staging environment** — production-only deploy.

## Conflicts to keep (see conflicts.md)
- migration count (321 vs 409 vs 430), worker job count (29 vs 35), tenants shape (multi-tenant spec vs single-tenant live), signed-image-unused (release vs deploy), Ollama reachability (design vs runtime), Google verifyIdToken hardening gap, WEBAUTHN_RP_ID hostname mismatch.
