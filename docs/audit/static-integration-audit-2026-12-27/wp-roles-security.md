# WP-AUTHZ — Role/Security Static Integration Findings

- Date: 2026-12-27 (static, no-runtime audit)
- HEAD at start: `c1d1e9d86 docs: external MCP security implementation evidence report` (branch `main`)
- Auditor: WP-AUTHZ subagent
- Status: COMPLETE
- Method: read-only grep/read of `src/`, `model-runtime/`; no services started, no mutations.

## 1. Role inventory (source of truth) + TIER map

**Canonical registry:** `src/lib/roles.ts:6-58` (`ROLES` const). 52 roles in use:
`operator, admin, sysadmin, supervisor, guardian, parent, hod, student, faculty, staff, worker, visitor, learner, caretaker, deputy_warden, hostel_manager, principal, vice_principal, oie, exam_branch, exam_superintendent, mess_incharge, emo, dean, chief_warden, controller_examinations, addl_controller_academic, addl_controller_results, addl_controller_automation, council, senate, board_of_studies, curricular_advisory, iqac, academic_audit, anti_ragging_committee, grievance_committee, timetable_committee, estate_committee, hostel`.

- `"vp"` is a **dead alias**: zero matches repo-wide; canonical is `vice_principal` (roles.ts:28; VP tool families `get_vp_*`/`prepare_vp_*` in model-runtime/permission-engine.ts:264-277).
- Committee roles (council…estate_committee) are registered but explicitly **not yet wired into any API route RBAC** (roles.ts:41-45 comment) — additive, fail-closed.
- `warden` removed 2026-11, folded into principal (roles.ts:15-18).
- `PRIVILEGED_ROLES = [sysadmin, admin]` (roles.ts:64); `SUPER_ADMIN_ROLES = [sysadmin]` (roles.ts:67). NOTE: roles.ts:63 comment "admin MFA gate" is stale — MFA was removed from authContext by design (`src/lib/authContext.ts:132,148,200`); step-up re-auth (`src/lib/step-up.ts`) is the live mechanism.

**TIER map** (NOT in `authorization.ts` — it lives in `src/server/policy/roles.ts:3-20`, imported by `src/server/http/mutation-guard.ts:22`):
- `TIER.PUBLIC=[]`, `SELF=[]` (any authenticated), `APPROVER` (principal, vice_principal, exam_branch, oie, hostel_manager, deputy_warden, caretaker, hod, staff, supervisor, exam_superintendent), `OPERATOR` (operator, principal, admin, sysadmin), `ADMIN` (admin, sysadmin), `SYSADMIN` (sysadmin), `MESS_INCHARGE` (mess_incharge, principal, admin, sysadmin), `APP` (20 interactive roles; excludes learner, emo, committees, dean/chief_warden/controllers, hostel).

**Enforcement core semantics:**
- `withAuthorization` (`src/middleware/authorization.ts:99-313`): JWT verify (`requireAuthenticatedUser` via bearer header **or `access_token` cookie fallback**, lines 48-59), device binding (134-149), password-change allowlist (150-164), role check with **delegation fallback** (176-182, via `resolveEffectiveRole(auth, allowed)` — scope arg omitted → campus-wide delegations only), signed trusted headers (265-286). Admin/sysadmin path default: line 107-108 — any `/api/admin/*` or `/api/sysadmin/*` route without explicit `requiredRole` defaults to `["admin","sysadmin"]`.
- **Delegation fallback** (`src/middleware/entityAuthorization.ts:44-79`): SQL match on `public.delegations` — active window, un-revoked, `role = ANY(wanted)`, `scope_entity IS NULL` when called from the route gate. **Does NOT check `can_mutate`, `requires_approval`, or `approved_by`** (grep confirms: `can_mutate` only read/displayed in admin/roles/delegate + steward/state + delegations/graph; `requires_approval` only in steward routes).
- `withApiChain` (`src/lib/api-chain.ts:57-139`): auth:user → withAuthorization → user rate-limit → `assertCsrf` (default true for authenticated mutations, line 72) → Zod body → handler.
- `withMutationGuard` (`src/server/http/mutation-guard.ts:42-122`): withAuthorization → user rate-limit (default 60/60s, line 44) → `requireTrustedHeaders` → `assertCsrf` → optional `assertFreshStepUp` (5-min window, step-up.ts) → handler. `withAdminMutation` bakes in `["admin","sysadmin"]`; `withMessMutation` bakes in `TIER.MESS_INCHARGE` (defined but **currently unused** by any route — mess routes use the three wrappers directly).
- Agent-tool gate: `model-runtime/permission-engine.ts:666-815` `canInvokeAgentTool(role, tool)` — **single primary `auth.role` only** (multi-role and delegation ignored → fail-closed). Family gates (STUDENT_READ/FACULTY_READ/STAFF_READ/HOD_READ/PRINCIPAL/VP/OPERATOR/SUPERVISOR/SYSADMIN/…) verified present and correctly ordered (executive prepare tools checked before the generic draft gate, lines 675-688; student tools student-only, 699-701). `SYSADMIN_READ_ROLES` is sysadmin-only (admin excluded) — line 511.
- `model-runtime/permission-engine.ts` `authorize()` (capability+credential layer, lines 830-864) is a separate deterministic gate; credentials only reach `executeTool` (870-878).

## 2. Role × module × action matrix (compact)

Legend: guard = route-level wrapper + in-handler re-check; "MISSING → AUTHZ-xx".

### 2.1 Attendance
| Role | Actions | Guard location |
|---|---|---|
| faculty | take/confirm/lock/amend own slot | `faculty/attendance/{take,confirm,lock,amend}/route.ts` — TIER.OPERATOR-style requiredRole + owner checks (lock:41-46 class ownership; amend:67 `lk.faculty_id !== auth.userId` unless hod/admin/sysadmin; confirm:74 authority list, 66-99 slot-owner resolution) |
| student | view own class attendance; dispute | `students/[id]/attendance` GET (professional roles, any student, line 64-81); disputes read `faculty/attendance/student-disputes` GET TIER.OPERATOR + assigned-class scoping (26-40) |
| hod | resolve corrections, condonation endorse | `hod/attendance/corrections/[id]/resolve` POST (hod/admin/sysadmin:12; dept boundary `u.department_id = $4` :28-41, fail-closed on empty dept); `attendance/condonation/[id]` POST stage-gated hod→principal→admin (38,55,73) |
| principal | condonation CAC decision | `attendance/condonation/[id]` :55 "Principal (CAC Chair) required" |
| faculty/hod/VP/principal/supervisor/… | export | `faculty/attendance/export` GET `FACULTY_ROLES.has(auth.role)` in-handler :96 |
| **MISSING** | — | none found (class scoping present in dispute read; export is unscoped by class — noted P3) |

### 2.2 Gate / Security
| Role | Actions | Guard location |
|---|---|---|
| faculty/operator/staff/hod/admin/sysadmin | verify student QR | `qr/verify` POST (32-33; no CSRF — log-only mutation, P3) |
| supervisor/admin/sysadmin | publish/close shifts, review | `security/shifts/publish` POST :88-89 (+inline CSRF :10); `security/shifts/[id]/close` :35 (+CSRF) |
| operator | check in, request handover | `security/shifts/handover` POST; accept: `handover/[id]/accept` :24-31 operator only when `to_operator_id = caller`, supervisor/admin accept-all (+CSRF) |
| hostel chain (deputy_warden/hostel_manager/caretaker/admin/sysadmin) | stop/allow student movement | `students/[id]/movement-stop` POST :139-146 role list + hostel-scope re-check in-handler |
| **MISSING** | — | none found |

### 2.3 Passes / QR
| Role | Actions | Guard location |
|---|---|---|
| student | create own pass | `passes` POST :383 (student/parent/guardian/admin/sysadmin/operator) |
| parent/guardian | create/view children's passes | `passes` POST :271-278 `getParentChildren` child-roll check; GET :63-66; `passes/[passId]` GET :54-65 owner-or-requester rule; `passes/[passId]/status` :43-52 `guardian_relations` join check |
| admin/sysadmin/principal | edit pass | `passes/[passId]` PUT :173 (withMutationGuard, 20/min) |
| admin/sysadmin/operator/supervisor/principal/caretaker | approve/reject/escalate | `passes/[passId]/action` POST :133 (withMutationGuard; block+gender scoping :129-150) |
| student/guardian/parent/admin/sysadmin | feedback (verify step) | `passes/[passId]/feedback` :58-59 (withMutationGuard) |
| student/admin/sysadmin | issue own QR token | `qr/me/rotating` GET :46-48, `qr/me/identity` :16-17 — no id param, self-only by construction |

### 2.4 Leave (hostel)
| Role | Actions | Guard location |
|---|---|---|
| student | view/create leave | `student/leave` GET/POST :151,:205-206 (student-only; POST withMutationGuard) |
| deputy_warden/hostel_manager/admin/sysadmin | approve/reject | `warden/leaves` POST :195 (withMutationGuard) + in-handler :117 role re-check + :124-133 block/gender scope, fail-closed on unknown student |
| parent/guardian/admin/sysadmin | acknowledge | `parent/leave/acknowledge` POST :68-71 (withMutationGuard; ward scoping :34-47 via `student_details.guardian_id = caller`) |
| agent (cron) | reminders/escalations/auto-expiry/GATE_ISSUED | `cron/leave-chain` POST :22-24 `requireCronAuth` (CRON_SECRET; **500 fail-closed when unset**, cron-auth.ts:17-19); status `PARENT_ACKNOWLEDGED → GATE_ISSUED` :119-138 ("gate_jwt" is an **unsigned JSON payload**, not a signed JWT) |
| operator/supervisor/admin/sysadmin | gate verifies chain | `gate/verify-leave-chain` GET :77-80 |
| hod/admin/sysadmin | view dept leaves | `hod/leaves` GET :79-82 + :31 dept filter for hod :36 |

### 2.5 Academic / Timetable
| Role | Actions | Guard location |
|---|---|---|
| principal | publish regulation (two-person + step-up) | `regulations/publish` POST :39 `auth.role !== "principal"` 403; two-person `approved_by <> drafted_by` :77; step-up token required :103-104 |
| principal/admin/sysadmin (+VP facilities-only) | publish/rollback policy | `principal/policy/publish-or-rollback` POST :187-191 — **Vp hard-block outside `facilities.config` :56-66**; meta-rule quorum :86-92; **AUTHZ-03 (SQL table interpolation + decorative step-up)** |
| faculty | register-advise decision | `faculty/registrations/advise` POST :35-50 mentee scoping, delegation escape (AUTHZ-13) |
| hod | dept leaves, corrections | see 2.1/2.4 |
| admin/sysadmin | admin attendance bulk import | `admin/attendance/bulk-import` POST :124 (withAdminMutation) |

### 2.6 Mess
| Role | Actions | Guard location |
|---|---|---|
| mess_incharge/principal/admin/sysadmin | mutations (serve, issues, lock-daily-rate, …) | `mess/serve` :200 withMutationGuard; `mess/issues` :100 withMutationGuard; `mess/register` :124 withApiChain; `mess/live` GET :137-138 role list; `withMessMutation` wrapper exists (mutation-guard.ts:182-190) but has **zero usages** — mess routes guard individually |
| staff | meal review via agent draft | `prepare_staff_meal_review` → AGENT_DRAFT_ROLES (permission-engine.ts:291-296) |
| student | my-token/my-qr | `mess/my-token`, `mess/my-qr` (self-scoped reads) |

### 2.7 Ops / Harness
| Role | Actions | Guard location |
|---|---|---|
| mess_incharge/caretaker/supervisor/worker | dev-harness live mutations | `ops/harness` POST :272-278 route gate (4 roles) + **per-mutation gate `MUTATION_ROLES` :34-46** (strict `auth.role` match, denials audited :62-67) — per-mutation gate neutralizes the route-level delegation fallback (a delegated "worker" still has `auth.role ≠ worker` and is blocked on every mutation) |
| supervisor | dispatch/verify worker SLA | `ops/supervisor/{dispatch,verify}` POST :78,:82 (withApiChain) |
| caretaker/hostel_manager/admin/sysadmin | night roll | `ops/caretaker/night-roll` :152-155; ticket `ops/caretaker/ticket` :150 |
| worker | task actions | `ops/worker/task-action` :98 (withApiChain) |
| admin | steward dev harness | `admin/steward/harness` POST :23-26 (withMutationGuard, `["admin"]` route + in-handler `!["admin"]` 403) |

### 2.8 Admin config
| Role | Actions | Guard location |
|---|---|---|
| admin/sysadmin | config CRUD (pass-types, college-info, emergency-contacts, exit-reasons, …) | all `withAdminMutation` (admin+sysadmin + CSRF + trusted-headers + 60/min RL) — e.g. `config/exit-reasons` :192-194 |
| admin/sysadmin | user management | `admin/users/[id]` — single-field UPDATEs only (no mass-assign); `supervisedGates` **sysadmin-only** :250-257 |
| admin/sysadmin | delegation grant | `admin/roles/delegate` POST :87-90 (withMutationGuard; **admin cannot delegate sysadmin** :38-44; rateLimit 5/min) |
| admin | delegate activate / timeout | `admin/steward/delegates/activate` :17-114 (withMutationGuard `["admin"]` + in-handler re-check) |
| sysadmin | cron/internal ops | `sysadmin/form-schemas` POST :101-104 `requiredRole:"sysadmin"`; `sysadmin/assignments` :44,:80 in-handler `isSuperAdmin`; `sysadmin/worker-jobs` GET :104 `["sysadmin","admin"]`; `sysadmin/topology/{manage,execute}` `["sysadmin","admin"]` + in-handler :61-63; `sysadmin/autonomous-cejos` :136-141 `["sysadmin","admin"]` |
| admin/sysadmin | sessions revoke, password reset, actions | `admin/sessions/revoke-all`, `admin/users/[id]/reset-password`, `admin/actions` — all `requiresStepUp: true` (step-up grep list) |

### 2.9 Sysadmin cron / jobs
| Role | Actions | Guard location |
|---|---|---|
| service (secret) | all `/api/cron/*` | `requireCronAuth` (x-cron-secret or Bearer, constant-time, **unconfigured → 500 fail-closed**, cron-auth.ts:16-26) |
| sysadmin (+admin on some) | outbox replay, automation controls | `sysadmin/outbox/replay` POST :43-46 `requiredRole:"sysadmin"`; `sysadmin/automation-controls/[id]` requiresStepUp |

### 2.10 Agent tools (model runtime)
| Role | Actions | Guard location |
|---|---|---|
| student | self-scoped reads only | `STUDENT_READ_ROLES = {student}` (permission-engine.ts:304); handlers never accept a foreign id (toolGateway.ts:555-559) |
| faculty/staff/hod | reads + `prepare_*` drafts | `FACULTY_READ_ROLES` :410, `STAFF_READ_ROLES` :451, `HOD_READ_ROLES` :457, `AGENT_DRAFT_ROLES` :291-296 (prepare gate) |
| principal / vice_principal | distinct families, cross-denied | `PRINCIPAL_*` :473-483, `VP_*` :485-494 checked **before** generic draft gate :675-688; `SYSADMIN_READ_ROLES` sysadmin-only :511 |
| any | executive inbox | `executive/ai/inbox` GET :220-226 route roles `[principal,vice_principal,admin,sysadmin]` + family gates second check |
| **MISSING** | — | agent-tool gate uses **primary role only** (toolGateway.ts:1207 `canInvokeAgentTool(auth.role, tool)`) — multi-role users and delegates fail-closed (no escalation, noted as asymmetry, not a vuln) |

## 3. Multi-user workflow traces

**W1 Student leave → guardian ack → warden → gate.** Hops:
1. `student/leave` POST (student) — route.ts:205-206.
2. `warden/leaves` POST (deputy_warden/hostel_manager/admin/sysadmin) — block+gender scoping in-handler :124-133 (fail-closed). ✓
3. `parent/leave/acknowledge` POST (parent/guardian) — ward scoping :34-47. ✓ **Guardian A cannot ack guardian B's child** (ward list = caller's wards only).
4. `cron/leave-chain` (CRON_SECRET) — PARENT_ACKNOWLEDGED → GATE_ISSUED, unsigned JSON "gate_jwt" :119-138.
5. `gate/verify-leave-chain` GET (operator/supervisor/admin/sysadmin) :77-80. ✓
No cross-user leakage hop found. P3: "gate_jwt" misnomer (unsigned payload; gate re-checks the DB row).

**W2 Faculty attendance → student view → dispute → resolution → reports.** Hops: `faculty/attendance/{take,confirm}` (owner/authority :66-99) → `lock` (class ownership :41-46) → student/`students/[id]/attendance` (professional roles, any-student — by design) → dispute: `faculty/attendance/student-disputes` (assigned-class scoping :26-40) → `hod/attendance/corrections/[id]/resolve` (dept boundary :28-41; empty `departmentId` → matches nothing, fail-closed) → `condonation/[id]` (HOD endorse :38 → Principal CAC :55 → admin fee-cleared :73, stage-gated) → `faculty/attendance/amend` (faculty_id check :67) + `export`. All hops server-guarded; no user-X-into-user-Y hop found.

**W3 Supervisor shift → guard accept → handover → duty → review.** `security/shifts/publish` (supervisor/admin/sysadmin :88-89) → `shifts/handover` POST (operator) → `handover/[id]/accept` (**operator only for own post :28; supervisor/admin accept-all :24-31**) → `security/posts`, `presence-ping` → `shifts/[id]/close` (supervisor+ :35-36). Scoped correctly.

**W4 Delegation.** Grant: `admin/roles/delegate` POST (admin/sysadmin; sysadmin grant blocked for admin granters :38-44). Effective: `resolveEffectiveRole` fallback at **every** `withAuthorization`-based gate (authorization.ts:176-182) — **a delegatee passes any `requiredRole` gate for a campus-wide delegation of a granted role**, ignoring `can_mutate`/`requires_approval` (AUTHZ-01/AUTHZ-05). Consuming in-handler checks: lockdown lift (hasActiveDelegation of VP :230-233) and faculty advise (faculty delegation :47). Expiry: SQL window (`now() BETWEEN starts_at AND expires_at`, entityAuthorization.ts:64). Scope: **only `scope_entity IS NULL` (campus-wide) rows match the route-level fallback** — entity-scoped delegations are inert there (entityAuthorization.ts:66). Revocation: **no endpoint exists** — `revoked_at` is never set by any API (grep: only `steward/delegates/activate` UPDATEs the table) → AUTHZ-09. Interaction with `/api/ops/harness`: route gate passes for a delegated ops role, but the per-mutation gate re-checks native `auth.role` (:61) → delegatee is blocked on all mutations (fail-closed, verified). Principal's own delegation surface (`principal/delegations` POST :205) writes to `delegation_logs` — a table **not read by any enforcement path** (dead surface, AUTHZ-08).

**W5 Isolation.** Guardian A vs B: leave-ack ✓ (ward scoping), guardian-link GET ✓ (`student/guardian-link` :79-87 self-only), guardian reverify ✓ (wards of caller :15-22), **`guardian/verify` ✗ (AUTHZ-07: no caller↔link binding)**; **`students/[id]/movements` ✗ (AUTHZ-02: any guardian sees any student's movements)**. Student own-record: `students/[id]` GET self check :28-34 + `history` :29-42 ✓. Faculty class scoping: disputes/confirm/lock ✓. HOD boundary: leaves :36 + corrections resolve :28-41 ✓ (fail-closed on null dept).

**W6 Separation of duties.** Lockdown: approval principal-only + step-up (PATCH :280-283), lift = principal/delegated-VP/sysadmin break-glass, **admin excluded from `LIFT_ROLES` :51,238-245** ✓; two-person PENDING_PRINCIPAL co-sign for admin/supervisor campus-wide creates :127-134 ✓. Regulation publish: principal-only + maker≠checker + step-up ✓ (`regulations/publish` :39,:77,:103). **VP exclusion verified** on lockdown lift (VP needs delegation :230-233) and policy publish (VP confined to `facilities.config` :56-66). Access-request decide: admin/sysadmin/principal (`access-requests/[id]/decide` :38-39) but **no maker≠checker check** (decider may be the requester) → AUTHZ-15. `sod.ts` `canBeChecker` + DB `maker_ne_checker` exist as reusable checks (institutional/sod.ts:41-52).

## 4. Findings

### P0

**AUTHZ-01 | P0 (latent, by-design gap) | OPEN | Delegation fallback grants any granted role through every route-level gate, incl. admin**
- Evidence: `authorization.ts:176-182` (fallback on `!ok`), `entityAuthorization.ts:59-69` (no `can_mutate`/`requires_approval`/`approved_by` filter; campus-wide `scope_entity IS NULL` rows match), `admin/roles/delegate/route.ts:87-90` (grants are admin/sysadmin-only; only `sysadmin` role grant is blocked :38-44 — `admin`/`principal`/`hod` grants are not).
- Expected: delegation grants are role-restricted (no self-role escalation), mutation-capable only when `can_mutate=true`, revocable, and ideally two-person for privileged roles.
- Observed: admin can delegate role `admin` to any user (e.g. a student) for a TTL window; that delegatee then passes the default `["admin","sysadmin"]` gate on all `/api/admin/*` and `/api/sysadmin/*` routes lacking an in-handler `auth.role` re-check (e.g. `students/[id]` PATCH handler re-checks `auth.role` :75 — blocked; but most admin routes do not). `can_mutate=false` and `requires_approval=true` rows are equally effective (AUTHZ-05). No revocation API (AUTHZ-09).
- Impact: single-admin privilege escalation to near-full admin surface for the delegation TTL; auditorially visible but operationally unrevocable early.
- Correction: in `resolveEffectiveRole`, filter `requires_approval = FALSE AND approved_by IS NOT NULL`; add an allowed-role ceiling per delegator (admin may not grant `admin`/`sysadmin`; grant `admin` only by sysadmin, two-person); honor `can_mutate` for POST/PATCH/DELETE methods; ship `POST /api/admin/roles/delegate/[id]/revoke` (sets `revoked_at`).

### P1

**AUTHZ-02 | P1 | OPEN | IDOR: any guardian/parent/professional reads any student's movement logs**
- Evidence: `students/[id]/movements/route.ts:49-58` — `requiredRole: [hod, dean, principal, vice_principal, supervisor, guardian, parent, admin, sysadmin]` (line 52-54) and the handler queries `movement_logs WHERE user_id = <path>` with **no ward/department scoping**. Guardian B reads child-of-guardian-A's 100 most recent in/out movements (location, curfew violations).
- Expected: guardian/parent limited to wards (`student_details.guardian_id`, as done in `parent/leave/acknowledge:34-47`); HOD limited to department.
- Observed: no such check; only the role gate.
- Impact: cross-guardian PII + location surveillance data; also dean/VP see every student's movement trail unscoped (wider than the intended "professional" surface of the sibling `overview` route).
- Correction: add ward-scope join for guardian/parent (`student_details.guardian_id = caller` or `guardian_relations`), dept filter for hod; keep unscoped only for admin/sysadmin/principal/supervisor per policy.

**AUTHZ-03 | P1 | OPEN | publish-or-rollback: user-controlled table name interpolated into SQL + decorative step-up token**
- Evidence: `principal/policy/publish-or-rollback/route.ts:51` `GOVERNED[body.domain] ?? { table: body.domain ?? "", keyCol: "policy_key" }` (fallback keeps attacker string), then `:134`/`:147` `UPDATE public.${g.table} … WHERE ${g.keyCol} = …`; step-up accepted as any ≥4-char string :72.
- Expected: unknown `domain` rejected (as `lint-and-dryrun` does :45-47 `if (!g) fail`); table identifier from a closed set; real `assertFreshStepUp`.
- Observed: principal/admin/sysadmin (VP blocked except facilities :56-66) can point the write at any `public.*` table that has the `policy_key`/`status`/`approved_by` columns; errors are swallowed by `.catch(() => ({}))`; quorum (`co_approver_id`) is required only when a `governance_matrix` row matches the key :77-94, so out-of-matrix keys bypass the two-person rule; a stolen principal cookie publishes **without** password re-entry.
- Impact: un-governed writes to governed policy tables + step-up bypass on a "principal-only" operation (the W6 principal-only claim is violated for admin/sysadmin here, which is at least role-consistent but not quorum-consistent).
- Correction: delete the fallback (`if (!g) fail`), whitelist `g.table`, replace token check with `assertFreshStepUp(auth.userId)` (as lockdown PATCH/DELETE do), require co-approver for every publish/rollback.

**AUTHZ-04 | P1 (latent P0 once a client is registered) | OPEN | External MCP: 116 role-prefixed tools bypass role-family and scope gates**
- Evidence: `register-external-tools.ts:40-64` registers `<role>.get_{context,dashboard,pending}` for 38 roles (plus 8 academic/faculty tools ≈ 122 specs; 6 are dead — `admin/` and `vice_principal/` modules don't exist at `src/lib/agent/tools/` → handler import fails, error JSON, fail-closed). `request-authorization.ts:82-87` `DOMAIN_POLICIES` covers only `academic|faculty|student|profile`; for a role-prefixed tool `getToolPolicy → null` → step 6 (role family) **skipped** (:167-174) and step 7 (scope) **vacuously true** (empty `requiredScopes`, :177-181).
- Expected: deny-by-default for unclassified prefixes (the registry file header claims this, external-read-only-registry.ts:8-9).
- Observed: any authenticated user + any registered active client (scopes can even be `[]`) may invoke `principal.get_dashboard`, `sysadmin.get_pending`, `guardian.get_pending`, etc. Executive handlers: `getPrincipalContext` self-asserts (`assertExecutiveRole`, principal/read-tools.ts:51-52) but `getPrincipalDashboard/PendingApprovals/Escalations/Delegations/Governance/EmergencyStatus/AcademicStatus` do **not** (read-tools.ts:77-415, no role asserts) → institution-wide executive data exposed cross-role.
- Impact: once `public.external_mcp_clients` gets one active row, the whole "strictly read-only, role-gated" boundary silently degrades; also `FAMILY_MEMBERS.student` includes faculty/hod/principal (request-authorization.ts:100), inconsistent with the internal `STUDENT_READ_ROLES = {student}` strictness.
- Correction: make unknown prefixes **deny** in `authorizeExternalRequest` (treat null policy as `unregistered_tool`); mirror the internal `*_READ_ROLES` sets into `DOMAIN_POLICIES`; drop non-self roles from the student family; delete or stub the 6 dead specs.

**AUTHZ-05 | P1 | OPEN | `can_mutate` flag stored but never enforced**
- Evidence: `can_mutate` written at `admin/roles/delegate:49,53` and `admin/steward/harness:51`; grep shows **zero** enforcement sites (`resolveEffectiveRole`, `hasActiveDelegation`, `authorize()` in workflow.ts:59-67 all ignore it).
- Expected: `can_mutate=false` delegations grant read-only effective access.
- Observed: a "read-only" delegation passes every mutation route gate (all gates are role-based, method-agnostic).
- Impact: scope creep of delegated authority; audit rows will show mutations attributed to non-mutable delegations.
- Correction: in `withAuthorization`, when `req.method` is mutating and the access came from the fallback, require `can_mutate = TRUE` on the matched row (or add `operation` filtering to `resolveEffectiveRole`).

**AUTHZ-06 | P1 | OPEN | /api/ops/harness mutates live production tables; worker self-closes own tickets**
- Evidence: `ops/harness/route.ts` — writes `domain_outbox` :81-96, `daily_mess_rates` :101-118, `work_orders` :155-167,:212-220; `proof_approval` (worker) :237-249 flips the **most recent** `PENDING_VERIFICATION` ticket to `CLOSED/VERIFIED` with no `closed_by`/maker-checker — the worker can verify their own proof; `rework_rejection` :223-235 and `fast_forward_sla_breach` :187-209 likewise operate on "latest" rows with no ownership check.
- Expected: dev-harness surfaces disabled outside dev (env-gated) or replaced with seeded test fixtures; verification by a role ≠ worker.
- Observed: per-mutation role gate is correct (:34-46, denials audited :62-67) but the capability itself (worker-closes-own-ticket, SLA breach forced) exists in the prod codebase, gated only by role.
- Impact: SoD violation on work-order closure; harness data pollution of live KPIs (procurement spike, duplicate locks).
- Correction: env gate (`NODE_ENV === "production"` → 404) or admin-tier; require `supervisor` for `proof_approval`; add `closed_by` to the UPDATE.

**AUTHZ-07 | P1 | OPEN | /api/guardian/verify: no caller↔link binding, OTP TTL not enforced**
- Evidence: `guardian/verify/route.ts:27-43` — looks up link by `linkId` (any guardian/parent/admin/sysadmin), checks only the SHA-256 OTP match; `verification_sent_at` is SELECTed but never compared to `now()`; the SMS claims "Valid for 15 minutes" (`student/guardian-link/route.ts:65`) with no server-side expiry; rate limit 5/min/user (:71) but OTP is 6-digit and guardian accounts are cheap to enumerate.
- Expected: caller must be the link's requesting student's guardian (or the link owner), OTP expiring at `verification_sent_at + 15min`.
- Observed: any caller who learns the OTP (intercepted SMS relay, replay) can flip any link to `verified`; stale OTPs remain valid indefinitely.
- Impact: guardian-link verification integrity (drives who sees a child's leave/movement data).
- Correction: join `student_details`/`guardian_links` to the caller's ward set as in `parent/leave/acknowledge`; enforce `verification_sent_at` freshness; invalidate on expiry.

### P2 (compact)

| Ref | Sev | Status | Title | Evidence (file:line) |
|---|---|---|---|---|
| AUTHZ-08 | P2 | OPEN | Principal delegation POST writes to dead table `delegation_logs` (never read by enforcement), ignores `delegate_user_id`, returns a fabricated `delegationId`; grant roles include admin/sysadmin | `principal/delegations/route.ts:156-173,191-195,205` |
| AUTHZ-09 | P2 | OPEN | No revocation endpoint for `public.delegations` (only TTL expiry); `revoked_at` set by nothing in the API | grep `UPDATE public.delegations` → only `steward/delegates/activate:34` |
| AUTHZ-10 | P2 | OPEN | Mutation route without CSRF: `principal/contents/upload` POST (withAuthorization only); the other 132 bare-withAuthorization mutation files all call inline `assertCsrf` | `principal/contents/upload/route.ts:120-122` |
| AUTHZ-11 | P2 | OPEN | 500s leaking raw `err.message` to client (SQL text/schema details): `principal/contents` :38,:64; `principal/governance/case-documents` :25; `principal/governance/analytics` :104; `hod/contents` :36,:61; `campus/goals` :34; `visitors/[id]` :34 ("DB_ERROR"); `cron/leave-chain` :157 (errMsg to cron caller) | as listed |
| AUTHZ-12 | P2 | OPEN | `faculty/registrations/advise`: active campus "faculty" delegation bypasses mentee scoping for ANY student's courses | `faculty/registrations/advise/route.ts:46-49` |
| AUTHZ-13 | P2 | OPEN | `access-requests/[id]/decide`: no maker≠checker (decider may be the requester) though `sod.canBeChecker` exists | `access-requests/[id]/decide/route.ts:17-30` vs `lib/institutional/sod.ts:41-52` |
| AUTHZ-14 | P2 | OPEN | `admin/steward/harness` inserts `requires_approval=TRUE, can_mutate=TRUE` delegations directly by SQL for "first active HOD / first active faculty" — grant-time check bypass; row is inert only because scope `'simulated'` matches nothing | `admin/steward/harness/route.ts` (case 1) |
| AUTHZ-15 | P2 | OPEN | `qr/verify` POST (scan log) has no CSRF/RL; `security/shifts/*` all have inline CSRF (verified) but no per-route RL | `qr/verify/route.ts:32-33` |
| AUTHZ-16 | P2 | OPEN | `sysadmin/topology/manage` + `worker-jobs` + `autonomous-cejos` admit `admin` despite the "Custodian boundary: only SYSADMIN writes" doctrine (form-schemas enforces it :101-104 — inconsistent) | `sysadmin/topology/manage/route.ts:61-63,126-129` |
| AUTHZ-17 | P2 | OPEN | /api/mcp gateway rate-limit **fails open** when the store is down (authz layer still closes) — availability-first, documented in-code | `api/mcp/route.ts:113-121` |

### P3 (compact)

| Ref | Title | Evidence |
|---|---|---|
| AUTHZ-18 | Hardcoded "system core account" UUID in student DELETE | `students/[id]/route.ts` (delete handler, "System core account cannot be deleted") |
| AUTHZ-19 | Failed-JWT first-40-chars logged | `authContext.ts:172` |
| AUTHZ-20 | "gate_jwt" is unsigned JSON | `cron/leave-chain/route.ts:123-138` |
| AUTHZ-21 | Stale "admin MFA gate" doc in roles.ts (MFA removed by design) | `roles.ts:63` vs `authContext.ts:132,148,200` |
| AUTHZ-22 | `withMessMutation` wrapper dead code (no usages) | `mutation-guard.ts:182-190` |
| AUTHZ-23 | cron leave-chain audit row fakes `roleContext: "deputy_warden"` for an agent actor | `cron/leave-chain/route.ts:141-149` |
| AUTHZ-24 | `TIER.APP` missing `learner`/`emo`/dean/controller roles used by agent surfaces | `server/policy/roles.ts:14-19` vs `permission-engine.ts:279-289` |

## 5. Theoretical test cases

| TC | Scenario | Actor + required permission | Preconditions | Expected API behavior | Expected DB change | Security implication | Static evidence | Runtime |
|---|---|---|---|---|---|---|---|---|
| TC-AUTHZ-01 | Delegatee passes admin gate | student w/ active campus delegation of `admin` | admin granted row via delegate endpoint | `/api/admin/*` gate 200 (delegationId in audit) | n/a (gate only) | AUTHZ-01 escalation | authorization.ts:176-182 | RUNTIME |
| TC-AUTHZ-02 | `can_mutate=false` blocked on POST | delegatee, row `can_mutate=false` | after AUTHZ-05 fix | 403 on POST/PATCH/DELETE through fallback; GET allowed | n/a | AUTHZ-05 | entityAuthorization.ts:59-69 | RUNTIME |
| TC-AUTHZ-03 | Revocation honored | delegatee, `revoked_at` set | new revoke endpoint | 403 on all fallback gates | `delegations.revoked_at` | AUTHZ-09 | — (missing) | RUNTIME |
| TC-AUTHZ-04 | Expired delegation | delegatee past `expires_at` | TTL window lapsed | 403; incident event emitted | n/a | window semantics | entityAuthorization.ts:64; authorization.ts:186-244 | RUNTIME |
| TC-AUTHZ-05 | Guardian B reads guardian A's child movements | guardian B | link A exists | **403 (after fix)**; currently 200 + rows | n/a | AUTHZ-02 IDOR | students/[id]/movements:49-58 | RUNTIME |
| TC-AUTHZ-06 | Guardian ack not their ward | guardian, foreign leaveRequestId | ward set disjoint | 403 "does not belong to your ward" | no status change | ward scoping | parent/leave/acknowledge:34-47 | RUNTIME |
| TC-AUTHZ-07 | Guardian verifies foreign link w/ stale OTP | guardian, link >15min old | OTP hash still set | **422/404 after fix**; currently 200 | `verification_status` flip | AUTHZ-07 | guardian/verify:40-43 | RUNTIME |
| TC-AUTHZ-08 | Unknown domain publish | principal, `domain="routing_policies"` (known) and `domain="users"` (unknown) | rows exist | known: UPDATE; unknown: **400 after fix**; currently silent swallow | `routing_policies.status` flip; none | AUTHZ-03 injection | publish-or-rollback:51,134,147 | RUNTIME |
| TC-AUTHZ-09 | Publish w/o fresh step-up | principal, cookie-only (no step-up <5min) | — | 401 STEP_UP_REQUIRED after fix; currently 200 | n/a | AUTHZ-03 | :72 vs step-up.ts:31-45 | RUNTIME |
| TC-AUTHZ-10 | MCP cross-role tool | student user + registered active client | one `external_mcp_clients` row | **403 role_not_in_tool_family after fix**; currently allowed → dashboard data | audit `mcp.request.*` row | AUTHZ-04 | request-authorization.ts:167-181 | RUNTIME |
| TC-AUTHZ-11 | MCP unregistered prefix | any client, tool `principal.get_dashboard` before fix | — | denied (`unregistered_tool`/family) | denial audit | AUTHZ-04 | :162-172 | RUNTIME |
| TC-AUTHZ-12 | Lockdown lift VP w/o delegation | vice_principal, no delegation row | ACTIVE rule exists | 403 "No active delegation" | no lift | SoD/VP exclusion | admin/lockdown:226-246 | RUNTIME |
| TC-AUTHZ-13 | Lockdown lift delegated VP | VP + active `vice_principal` delegation | row in delegations | 200 lift w/ audit `role=vice_principal` | `lockdown_rules.status=LIFTED` | delegation lift | :230-233 + workflow.ts:54-69 | RUNTIME |
| TC-AUTHZ-14 | Two-person lockdown co-sign | supervisor campus-wide create | — | status PENDING_PRINCIPAL; only principal PATCH approves (403 for others) | `approved_by` set on PATCH | quorum | admin/lockdown:127-136,178-186 | RUNTIME |
| TC-AUTHZ-15 | Worker self-close ticket | worker, `proof_approval` | latest ticket is worker's own | **403 after fix**; currently CLOSED | `work_orders.status` | AUTHZ-06 SoD | ops/harness:237-249 | RUNTIME |
| TC-AUTHZ-16 | Ops-harness per-mutation gate | caretaker fires `dispatch_urgent_task` | — | 403 FORBIDDEN + `OPS_HARNESS_DENIED` audit | n/a | gate interaction | ops/harness:55-73 | RUNTIME |
| TC-AUTHZ-17 | Delegatee on ops harness | student w/ campus `worker` delegation | — | route gate passes, per-mutation 403 (native role) | n/a | fallback neutralized | :272-278 + :61 | RUNTIME |
| TC-AUTHZ-18 | HOD empty dept fail-closed | hod, `department_id IS NULL` resolves correction in dept | — | 0 rows → 404 | no update | boundary | hod/corrections/[id]/resolve:28-41 | RUNTIME |
| TC-AUTHZ-19 | Access-request self-decide | principal who requested, `decide` | pending row | allowed today (no maker≠checker); **403 after fix** | `decided_by=caller` | AUTHZ-13 | access-requests/[id]/decide:17-30 | RUNTIME |
| TC-AUTHZ-20 | Cron endpoint w/o secret | any caller | `CRON_SECRET` unset | 500 fail-closed | none | cron-auth | cron-auth.ts:17-19 | RUNTIME |

## 6. RUNTIME_REQUIRED backlog

1. Reproduce AUTHZ-01: create admin→student `admin` delegation, hit one default-gated `/api/admin/*` route; confirm 200 + audit `delegationId`.
2. Execute TC-AUTHZ-05/07 (IDOR + stale OTP) against seeded guardian fixtures; confirm 200 pre-fix.
3. AUTHZ-03: `domain="users"` unknown-table call by principal; confirm silent no-op + audit; then `routing_policies` quorum bypass with a non-matrix key.
4. Register one test client row to demonstrate AUTHZ-04 cross-role dashboard leak (student → `principal.get_dashboard`), then apply the deny-unknown-prefix fix and re-run.
5. Confirm `assertFreshStepUp` wiring difference: publish-or-rollback (decorative token) vs lockdown PATCH/DELETE (real step-up) — verify 401 STEP_UP_REQUIRED on the latter with a stale session.
6. Verify vitest suites mock Postgres and run side-effect-free before using them as evidence for delegation/CSRF claims (per package rule; not executed in this audit).

## 7. NOT_INSPECTED within package (honest scope)

- 1,389 API routes total; ~350 inspected in depth (enforcement core, delegation surface, all 6 workflow families, IDOR families named in the brief, mess/ops/harness, MCP boundary, sysadmin/cron). Matrix in §2 is by **module + sampled route**, not exhaustive per-route enumeration.
- `faculty/ai/{intake,mission}` and `staff/ai/*` sampled at guard level (route role + in-handler re-assertion for `confirm`/`execute`/intake); their payload-ownership paths (changeset confirm) were verified via `lib/faculty/mission.ts:272-274` and `lib/faculty/confirmation.ts:61,175,215` — the ownership fix **holds** — but `staff/ai/*` handlers were not line-read.
- `executive/ai/inbox` verified at gate level (route + family); its sub-tool handlers (`getVpExamAccess` etc.) were not line-read.
- `security/gates/[gateId]/logs*`, `security/live`, `muster/*`, `mess/*` sub-routes beyond the sampled set; `v1/identity/*` (its own `withIamAuth/withIamMutation` permission-string guard family) — counted, not audited.
- `model-runtime` credential-lookup implementation (the `CredentialLookup` injection point) and `lib/agent/redactor` DLP field list not read.
- No runtime execution at all: every "currently 200 / currently 403" claim is a static inference from the guard chain; runtime verification is itemized in §6.
