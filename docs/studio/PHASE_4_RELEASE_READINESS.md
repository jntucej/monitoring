# CEJOS — Phase 4 Release Readiness

**Scope:** `/sysadmin/cejos/studio` (Phases 1–4).
**Stance:** this is an assessment, **not** a deployment. Production readiness is
**not** claimed merely because static checks pass. Every item is graded against
real evidence; unknowns are marked as such.

---

## 1. Assessment summary

| Dimension | Grade | Basis |
|---|---|---|
| Feature completeness | **Ready** | Phases 1–4 implemented; 115/115 targeted tests pass |
| API compatibility | **Ready** | Envelope contract stable; new routes follow `withApiChain` conventions |
| Database migration readiness | **Conditionally ready** | Migrations authored, **not executed**; deployment must apply them |
| Security posture | **Ready** | Source-backed review found no defect; regression-tested |
| Performance | **Partially assessed** | Code-split implemented; bundle bytes **Blocked** by pre-existing build conflict |
| Accessibility | **Partially assessed** | Focus trap + accessible primitives added; axe/SR/browser **Not tested** offline |
| Error recovery | **Ready** | Retry/abort/conflict/empty/error states tested |
| Observability | **Ready** | Reliability Center + Activity Timeline + evidence/freshness model |
| Backup & recovery dependencies | **Assessed** | Reliability Center reports backup freshness from the real host dir |
| Documentation | **Ready** | 5 studio docs updated + 9 phase report docs |
| Rollback considerations | **Ready** | Additive changes; migrations are additive (new column + sequence) |

---

## 2. Prioritized list

### 2.1 Release blockers (must resolve before production)

| # | Blocker | Why it blocks | Owner action |
|---|---|---|---|
| B1 | **Migration `20290118000000_studio_events_monotonic_id.sql` not applied** | The SSE poll keys on the new `id` column; until the migration runs, the live event stream delivers no persisted rows. | Deployment applies the migration (authored, idempotent). |
| B2 | **Pre-existing parallel-route conflicts break `next build`** | `(admin)/admin/analytics` vs `admin/analytics`, `(supervisor)/...` vs `supervisor/...`, `/api/dev/app-map` duplicate — the app cannot be built for production at all. Introduced by commit `1df5812cb`, unrelated to Studio. | Resolve the duplicate route groups (separate, authorized task). **This is the hardest release gate.** |

### 2.2 High-risk issues

| # | Issue | Risk | Mitigation |
|---|---|---|---|
| H1 | Bundle-byte performance impact unmeasured | Code-split is implemented but its first-load benefit is unquantified offline | Measure after B2 is resolved |
| H2 | Browser E2E + axe-core not run | Palette/timeline/canvas keyboard + a11y behaviour unverified in a real browser | Run Playwright + axe once a browser harness exists |
| H3 | Three dormant event types | `agent.manifest.updated`, `policy.verification.failed`, `system.health.changed` have no publisher; ControlStudio subscribes but never receives them | Accepted (labelled dormant); add real publishers only when a real source exists |

### 2.3 Medium-risk issues

| # | Issue | Risk | Mitigation |
|---|---|---|---|
| M1 | `/api/sysadmin/logs` queries `audit_events` with wrong columns | Latent correctness bug in a sibling route (not Studio) | Out of scope; flagged for a future fix |
| M2 | Primitive adoption is incremental | Only 2 workspaces migrated; others keep working markup | Adopt incrementally; no behaviour change required |
| M3 | MemoryGraph list not virtualized | Could slow on very large knowledge sets | Defer until a measured dataset justifies it (react-virtual available) |

### 2.4 Accepted limitations

| # | Limitation | Why accepted |
|---|---|---|
| A1 | Migrations authored-not-executed | Directive boundary; deployment owns execution |
| A2 | No production deployment / live API calls | Directive boundary; offline-only phase |
| A3 | Offline-only verification (no browser/DB/LLM) | Directive boundary; all claims scoped to what was actually run |
| A4 | Dormant event types | No real write source exists; fabricating them would violate the honesty rules |

---

## 3. Migration readiness detail

| Migration | State | Risk if skipped |
|---|---|---|
| `20290118000000_studio_events_monotonic_id.sql` | Authored, idempotent (`IF NOT EXISTS`, backfill, sequence) | SSE live stream delivers no persisted rows (Phase 3 event bus inert) |
| `20290114000000_knowledge_edges.sql` (Phase 2) | Authored | Typed edges absent; MemoryGraph falls back to derived edges |
| `20290113000000_brainstorm_boards_version.sql` (Phase 1) | Authored | Board concurrency degrades to last-write-wins |

All three are **additive** (new column / new table), so rollback is a drop of the
additive object — no destructive migration is required to roll back.

---

## 4. Rollback considerations

- **Code:** Phase 3 + 4 changes are additive (new routes, new components, new
  primitives). Reverting the Phase 4 commit removes code-splitting + primitives
  + focus trap without affecting Phase 1–3 behaviour.
- **Database:** the only Phase 3/4 migration adds a nullable-then-backed
  `id` column + sequence + index. Rolling back = drop the index + column +
  sequence; the original `event_id UUID` PK is untouched.
- **No Gate Monitor changes** — the CEJOS/Gate Monitor isolation boundary is
  preserved.

---

## 5. Verdict

**Studio (Phases 1–4): feature-complete, security-sound, and regression-tested
offline.** It is **not** production-ready yet, for two concrete reasons:

1. **B2** — the repository cannot currently produce a production build because of
   pre-existing parallel-route conflicts unrelated to Studio. This must be
   resolved by whoever owns those route groups.
2. **B1** — the studio event migration must be applied by deployment before the
   live event stream functions.

Once B2 and B1 are cleared, and H1/H2 (measured perf + browser a11y/E2E) are
verified in a real environment, Studio is suitable for production release. Until
then, the honest status is **conditionally ready — blocked on build + migration
execution**.
