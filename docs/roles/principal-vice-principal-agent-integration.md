# Principal & Vice Principal — Role-Intelligence Agent Integration

**Status summary (as of 2026-12-27, dev repo, no production touched):**
- P0 security findings (eight `vp` defects, unguarded `/api/ops/harness`) — **Verified corrected** (regression suites green).
- Principal + Vice Principal capability families over the shared gateway — **Implemented + Tested + Verified**.
- Shared action inbox BFF + floating-agent inbox tab + page shortcuts — **Implemented + Tested** (route-level), UI render paths **Implemented** (type-checked; browser verification pending a running dev server).
- Production isolation — **Verified by construction** (all new surfaces are read-only retrieval + confirmation-bound drafts; no write path added; no production endpoint/DB/notification touched).

---

## 1. P0 security findings — verification evidence

### F1 — Eight `vice_principal` authorization defects ("vp" role value)

Live state: **all eight routes already gate on the canonical `vice_principal`**
(commit `eaecedcf1` replaced the dead `"vp"` value in 10 route files; this
checkout verified file-by-file on 2026-12-27).

| # | Route | Guard (verified in source) | Regression proof |
|---|-------|---------------------------|------------------|
| 1 | `/api/class-sessions/[sessionId]/confirm` | `AUTHORITY = ["hod","vice_principal","principal","admin","sysadmin"]` | `tests/unit/vp-role-authz.test.ts` §1 |
| 2 | `/api/class-sessions/confirm-bulk` | same AUTHORITY | §2 |
| 3 | `/api/class-sessions/confirmations/today` | same AUTHORITY (GET) | §3 |
| 4 | `/api/class-sessions/reviews/[reviewId]/reply` | `STAFF = Set(["faculty","hod","vice_principal","principal","admin","sysadmin"])` | §4 |
| 5 | `/api/assignments` (GET/POST) | AUTHORITY | §5 |
| 6 | `/api/assignments/[assignmentId]/bulk-grade` | AUTHORITY | §6 |
| 7 | `/api/assignments/[assignmentId]/confirm-complete` | AUTHORITY | §7 |
| 8 | `/api/assignments/[assignmentId]/grade/[studentId]` | AUTHORITY | §8 |

Each suite proves, per route: `vice_principal` is **granted** (2xx, service
reached), `principal`/`hod`/`admin`/`sysadmin` **retain** authority,
`faculty` stays self-scoped (foreign-ownership 403s), and
`student/worker/operator/mess_incharge/supervisor` are **denied** (403,
service not reached). 94 tests.

### F2 — Unguarded `/api/ops/harness`

Live state: **corrected in two layers** (commit `eaecedcf1` + this task):
1. Route-level: `withApiChain(implPost, { auth: "user", requiredRole:
   ["mess_incharge","caretaker","supervisor","worker"] })` — `withAuthorization`
   enforces `requiredRole` with delegation fallback + incident detection
   (`src/middleware/authorization.ts:165-249`).
2. **Per-mutation catalog gate (added this task)** in `src/app/api/ops/harness/route.ts`:
   each of the 11 mutations is reserved to its catalog role
   (`MUTATION_ROLES` map: 3× mess_incharge, 2× caretaker, 2× supervisor, 4× worker);
   a mismatch returns 403 **and** audits `OPS_HARNESS_DENIED`; unknown
   mutations are rejected before the switch (no catalog probing).

Negative-authorization proof (`tests/unit/ops-harness-authz.test.ts`, 41 tests):
principal, vice_principal, admin, sysadmin, student, faculty, hod, operator
are each denied **all** mutations; every catalog role is denied the other
three roles' mutations; every authorized (mutation, role) pair returns 200.

### F3 — Documentation drift (corrected or verified where safe)

| Item | Live finding | Action |
|------|-------------|--------|
| Principal lockdown "unrestricted GET/POST/DELETE" | PATCH approve is principal-only + step-up; DELETE lift = principal / **delegated** VP / sysadmin break-glass; POST initiate activates immediately for principal; GET = console list | `RBAC.md` §Executive Authority Boundaries + `principal.yaml` `emergency_lockdown` now state PATCH-only command semantics |
| `/api/mess/serve` Principal-authorized | Live guard = `operator/mess_incharge/admin/sysadmin` only — **Principal and VP NOT authorized** | Documented in `RBAC.md`; not exposed as a capability anywhere in the new tool families |
| `/api/academic-status/pending` "documented path incorrect" | **Both** `/api/academic-status` and `/api/academic-status/pending` exist and are live; the pending queue is a dedicated approver route (APPROVER_ROLES incl. VP) | No doc change needed — verified; recorded here to prevent re-flagging |
| `principal.yaml` → `/api/permissions/approved` (nonexistent) | Fixed in `eaecedcf1` (points at `/api/permissions` + `/permissions/bulk`) | Verified in current file |
| `/api/admin/roles/delegate` existence | Route exists (`src/app/api/admin/roles/delegate/route.ts`) | Verified — delegation prepare card points at it |
| `permissions/bulk` duplicate principal entry | Fixed in `eaecedcf1` | Verified |
| `sysadmin/sentinel/incidents` dead `super_admin`/`security_lead` | Fixed in `eaecedcf1` | Verified |
| `withMessMutation` claims broad usage, zero usages | Confirmed: exported from `src/server/http/mutation-guard.ts:182`, **zero** importers | Left in place (removal is out of scope and not a security issue); recorded as dead-but-harmless |

---

## 2. What was implemented (this task)

| Area | Files | Status |
|------|-------|--------|
| Per-mutation ops/harness gate + audit | `src/app/api/ops/harness/route.ts` | Implemented, Tested |
| 8-route VP regression suite | `tests/unit/vp-role-authz.test.ts` (94 tests) | Tested |
| ops/harness authorization suite | `tests/unit/ops-harness-authz.test.ts` (41 tests) | Tested |
| Executive context resolver (fail-closed, delegation-aware) | `src/lib/executive/context.ts` | Implemented, Verified (unit) |
| Principal read tools (8) | `src/lib/agent/tools/principal/read-tools.ts` | Implemented, Tested |
| Principal prepare tools (5, confirmation-bound drafts) | `src/lib/agent/tools/principal/prepare-tools.ts` | Implemented, Tested |
| VP read tools (9) | `src/lib/agent/tools/vice-principal/read-tools.ts` | Implemented, Tested |
| VP prepare tools (4, confirmation-bound drafts) | `src/lib/agent/tools/vice-principal/prepare-tools.ts` | Implemented, Tested |
| Tool registry + family-specific role sets (fail-closed) | `model-runtime/permission-engine.ts` (`PRINCIPAL_READ_ROLES`, `VP_READ_ROLES`, `*_PREPARE_*` + gates) | Implemented, Tested |
| Gateway dispatch for 24 new tools + draft-event wiring | `src/lib/agent/toolGateway.ts` | Implemented, Tested |
| Bot BFF tool allow-list (read + prepare names) | `src/lib/schemas/bot.ts` `AGENT_TOOL_NAMES` | Implemented (uncommitted), schema-wiring suite passes |
| Shared executive action-inbox BFF (role-resolved, read-only) | `src/app/api/executive/ai/inbox/route.ts` | Implemented, Tested (11 tests) |
| Floating-agent inbox tab for both leadership roles | `src/components/bot/FloatingAgent.tsx` | Implemented (type-checked; browser check pending) |
| Executive inbox UI (role-scoped task cards + ask-agent) | `src/components/bot/ExecutiveSmartInbox.tsx` | Implemented (type-checked; browser check pending) |
| Page-level agent shortcuts (Principal home, VP home) | `src/components/bot/ExecutiveAgentShortcut.tsx` + both `(approver)` home pages | Implemented (type-checked; browser check pending) |
| RBAC authority-boundaries section | `RBAC.md` | Implemented (docs) |
| Principal lockdown action doc | `product-delivery-roles/01-roles/principal.yaml` | Implemented (docs) |
| Executive capability isolation + honesty suites | `tests/unit/executive-agent-tools.test.ts` (59 tests) | Tested |

## 3. Role capability matrix (implemented)

**Shared (single runtime, mission/draft infra, one floating agent):**
- Context envelope, redactor, tracer, kill-switch, conversation store,
  `/api/bot/chat` BFF, `buildDraftAction` confirmation-bound cards.

**Principal-only family (`PRINCIPAL_READ_ROLES = {principal, admin, sysadmin}`):**
`get_principal_context|dashboard|pending_approvals|escalations|delegations|governance|emergency_status|academic_status`
+ prepares: `circular_decision|policy_publication|escalation_response|delegation|lockdown` (PATCH/POST drafts, step-up noted).

**Vice-Principal-only family (`VP_READ_ROLES = {vice_principal, admin, sysadmin}`):**
`get_vp_context|dashboard|academics|pending_approvals|bridge|exam_access|class_issues|hostel_summary|history`
+ prepares: `vp_escalation|circular_decision|deadline_change|exam_access_decision`.

**Explicitly NOT shared (verified by `tests/unit/executive-agent-tools.test.ts`):**
- VP cannot invoke any principal-family tool (reads or prepares); principal
  cannot invoke any VP-family tool. Neither role inherits the other's queue:
  approval counts are computed at the caller's own `current_stage`.
- admin/sysadmin are the operator surface for both families (consistent with
  the HOD tool family precedent: institution-wide operators).

## 4. Governance safety (verified in tests)

- Quorum: no tool fabricates co-signatures; `get_principal_governance` returns
  sign endpoints only; prepare cards carry `approval_chain` +
  `requires_confirmation: true`.
- Delegations: `prepare_principal_delegation` caps windows at 90d, requires
  delegatee + role + scope; VP lift-ability is **live-checked** via
  `hasActiveDelegation` inside `resolveExecutiveContext` (`vp_delegated_active`),
  never cached in conversation state.
- Policy publication/rollback: prepare only; lint/dry-run + explicit
  authorized approval remain at the route.
- Lockdown: `prepare_principal_lockdown` emits PATCH-approve (principal) or
  POST-initiate cards with the execution boundary spelled out; nothing in the
  agent executes a lockdown.
- VP escalation bridge: `prepare_vp_escalation` verifies a cited ticket
  exists before drafting (evidence-backed), and the flag row is only created
  by the real guarded `POST /api/vp/bridge` after confirmation.
- Conversational intent is never execution: every sensitive path ends in a
  draft card; the card's endpoint re-checks role/CSRF/step-up at call time.

## 5. Testing evidence (commands + results, 2026-12-27)

```
npx vitest run tests/unit/vp-role-authz.test.ts tests/unit/ops-harness-authz.test.ts \
               tests/unit/executive-agent-tools.test.ts tests/unit/executive-inbox-route.test.ts \
               tests/ai/agent-evals.test.ts tests/unit/role-tool-schema-wiring.test.ts
→ 235 tests passed (235), 6 files, 0 failed/skipped
```
- `vp-role-authz`: 94/94 (all 8 routes × role matrix)
- `ops-harness-authz`: 41/41 (route guard + per-mutation + negatives)
- `executive-agent-tools`: 59/59 (family isolation, honesty, drafts, delegation)
- `executive-inbox-route`: 11/11 (guard, per-role queue, no-fabrication)
- `agent-evals`: 19/19 (pre-existing redaction/eval suite — no regression)
- `role-tool-schema-wiring`: 21/21 (pre-existing schema-wiring suite — no regression)

`tsc --noEmit` (non-incremental): 0 errors in any file created/modified by
this task. 64 pre-existing errors remain in unrelated modules
(resource-library, chat-hub, admin resource-permissions) — documented, not
introduced.

## 6. What remains (Blocked / Not yet done — stated precisely)

| Item | Status | Reason / next step |
|------|--------|--------------------|
| Browser-level verification of the inbox tab, page shortcuts, and draft-card rendering | **Blocked** on a running dev server | Requires `next dev` + seeded DB + a principal/VP session; will run in the authorized test environment (server-level testing is out of scope here per §3 of the brief) |
| Notification outbox integration for "mission created / review required" events | **Not implemented** (deliberately) | The new surfaces only **prepare** drafts; no new notification trigger exists yet. Reuses existing outbox when a confirmed execution path is built server-side — out of scope for read+prepare integration |
| LLM-driven natural-language tool *selection* for the executive roles | **Not implemented** | By design (repo convention since 2026-12-25: explicit `body.tool`, no keyword guessing). The LLM summarizes tool output; tools are selected by UI affordances or explicit client tool names |
| Monitoring/proactive-intelligence schedulers for the two roles | **Not implemented** | No new scheduler created (brief §19: avoid duplicate infrastructure). Existing `deadline-ticker`/outbox workers already watch `deadline_watches`; the `sla_breaches_open` context field surfaces their state on demand |
| 8-route "vp" defect re-introduction guard | **Covered** by `vp-role-authz` regression suite | — |

## 7. Rollback

- All changes are additive files + targeted edits; no migrations, no schema
  changes, no new tables, no config/env changes.
- Rollback = revert the listed files (git) and delete the new
  `src/lib/executive/`, `src/lib/agent/tools/principal/`,
  `src/lib/agent/tools/vice-principal/`, `src/app/api/executive/` trees.
  No data migration or outbox impact. Feature can also be disabled at
  runtime by removing the new tool names from `AGENT_TOOL_NAMES` in
  `src/lib/schemas/bot.ts` (chat BFF stops accepting them; routes stay
  intact and guarded).

## 8. Production isolation

No production endpoint, database, credential, DNS, notification, or service
was contacted or modified. Every new server surface is read-only retrieval
or a confirmation-bound draft; execution remains in the pre-existing,
individually-guarded routes (CSRF + role + step-up + quorum). Development
tests run against mocked Postgres only.
