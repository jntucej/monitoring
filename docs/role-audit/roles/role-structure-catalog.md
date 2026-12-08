# Gate Monitor — Role Structure Catalog (5-Block Model)

> **Method.** Every role is modeled as **identity + scope + tier + permission/guardrail
> contract**. Status tags keep this honest against the code:
>
> - **IMPLEMENTED** — role key, tier, scope, and guardrails all exist in source.
> - **PARTIAL** — role key + some guardrails exist; some blocks are inferred or incomplete.
> - **DESIGN-ONLY** — not a real `roles.ts` key today; proposed as a new role/committee.
>
> **Primitives this catalog maps onto (all verified present):**
> - RBAC + ABAC + quorum → `src/lib/middleware/governance.ts` (`governance_matrix`)
> - Escalation routing → `src/lib/escalation-ladder.ts` (`LADDER` per domain)
> - Atomic audit/timer/outbox → `src/lib/kernel/outbox.ts` (`withOutboxTransaction`)
> - Time-bound delegation → `src/lib/institutional/workflow` + `resolveEffectiveRole`
> - Step-up confirmation → `assertFreshStepUp` (`requiresStepUp` in mutation guards)
> - Custodian → `SYSADMIN` (`isSuperAdmin`, RLS-drift, break-glass lift)

## Tier legend (matches `src/server/policy/roles.ts` TIER + `getRoleTier`)

| Tier | Meaning |
|------|---------|
| **T0 University/Statutory** | Council, Senate, BoS, CAC, IQAC, statutory audit/grievance/anti-ragging bodies |
| **T1 Executive/College Leadership** | principal, vice_principal, dean, sysadmin, admin, controller_examinations, addl_controller_* |
| **T2 Academic/Exam** | hod, faculty, oie, exam_branch, exam_superintendent, emo, chief_warden |
| **T3 Hostel/Estate/Gate/Office Ops** | supervisor, caretaker, deputy_warden, hostel_manager, mess_incharge, operator, worker |
| **T4 Student/Family/Visitor/Alumni** | student, guardian, parent, visitor |

> Note: `sysadmin`/`admin` sit at T1 as **system custodians** despite not being
> "leadership" in the academic sense. The model separates *who operates* (T2/T3),
> *who owns/approves* (T1), and *who custodies integrity* (SYSADMIN).

---

## GROUP A — Executive & Custodian (T1)

```yaml
# ── SYSADMIN — the system custodian ─────────────────────────────────────────
role_key: SYSADMIN
title: "System Administrator (Custodian)"
category: governance
status: IMPLEMENTED
scope:
  departments: [all]
  blocks_or_gates: [all]
  desk_units: [all]
  map_access: audited_telemetry        # DESIGN field — sysadmin sees full telemetry
  custodian: true                     # enforces schema/outbox/audit/quorum integrity
accountability:
  stewards: [admin]                   # admin drafts; sysadmin custodies
  owners: [principal]                 # institutional owner of policy decisions
  custodian: SYSADMIN
can_do:
  - lift campus lockdown (break-glass, step-up)
  - view full audit trail (scope=all)
  - grant sysadmin role (2nd-approval, via operator_actions)
  - infrastructure ops: deploy, backup, RLS-drift, topology, recovery
  - quorum co-sign (governance_matrix meta-rule partner)
cannot_do:
  - grant sysadmin without 2nd sysadmin approval
  - approve principal-only policies unilaterally
escalation:
  domain: governance
  ladder: [admin, principal, sysadmin]   # LADDER.governance
  sla_target_hours: 1
  escalate_to: [principal]
  delegate_allowed: true               # /api/admin/roles/delegate
  requires_quorum: true                # governance_matrix edits = PRINCIPAL+SYSADMIN step-up
evidence:
  - src/lib/roles.ts:51 (SUPER_ADMIN_ROLES)
  - src/app/api/admin/lockdown/route.ts (LIFT_ROLES break-glass)
  - src/lib/middleware/governance.ts (immutability meta-rule)
  - src/app/api/sysadmin/rls/drift/route.ts
```

```yaml
# ── ADMIN — institution operator / steward ──────────────────────────────────
role_key: ADMIN
title: "Administrator"
category: admin
status: IMPLEMENTED
scope:
  departments: [all]
  blocks_or_gates: [all]
  desk_units: [all]
  map_access: scoped_telemetry         # DESIGN field
accountability:
  stewards: []
  owners: [admin]                     # owns day-to-day admin surface
  custodian: SYSADMIN                 # admin cannot self-custody
can_do:
  - manage users, roles (non-sysadmin), passwords, bulk import
  - campus lockdown → PENDING_PRINCIPAL (two-person; cannot self-activate)
  - manage gates, alerts, mess, academic, passes, notifications
  - delegate time-bound roles (NOT sysadmin — L-03 guard)
cannot_do:
  - grant or delegate sysadmin role
  - lift campus lockdown (principal/sysadmin only)
  - suspend last active sysadmin (U-02 guard)
  - view audit scope=all (sysadmin-only)
escalation:
  domain: governance
  ladder: [admin, principal, sysadmin]
  sla_target_hours: 24
  escalate_to: [principal]
  delegate_allowed: true
  requires_quorum: true               # governance_matrix needs PRINCIPAL+SYSADMIN
evidence:
  - src/server/policy/roles.ts (TIER.ADMIN = [admin, sysadmin])
  - src/app/api/admin/roles/delegate/route.ts (L-03 guard)
  - src/app/api/admin/users/[id]/route.ts (U-02 guard)
```

```yaml
# ── PRINCIPAL — institutional data owner / approver ────────────────────────
role_key: PRINCIPAL
title: "Principal"
category: academic
status: IMPLEMENTED
scope:
  departments: [all]
  blocks_or_gates: [all]
  desk_units: [all]
  map_access: scoped_telemetry
accountability:
  stewards: [hod, admin]
  owners: [principal]                 # owns policy/academic decisions
  custodian: SYSADMIN
can_do:
  - activate campus lockdown directly (PENDING not required)
  - lift lockdown (direct authority)
  - approve PENDING_PRINCIPAL rules (two-person partner)
  - delegate time-bound roles
  - policy publish/rollback + quorum sign
  - institution-wide oversight (escalations, decisions, audit)
cannot_do:
  - custody-level infra (RLS drift, deployments — sysadmin)
escalation:
  domain: all
  ladder: [admin, principal, sysadmin]
  sla_target_hours: 2
  escalate_to: [sysadmin]             # last resort
  delegate_allowed: true
  requires_quorum: true
evidence:
  - src/app/api/admin/lockdown/route.ts (CREATE/LIFT_ROLES)
  - src/app/api/sysadmin/quorum/cosign/route.ts
  - src/app/api/principal/policy/publish-or-rollback/route.ts
```

```yaml
# ── VICE_PRINCIPAL / DEAN / CONTROLLERS (T1, PARTIAL) ──────────────────────
role_key: VICE_PRINCIPAL
title: "Vice Principal"
category: academic
status: PARTIAL            # role key exists; dedicated API surface is thin
scope:
  departments: [all]
  map_access: scoped_telemetry
accountability:
  stewards: [hod]
  owners: [principal, vice_principal]
  custodian: SYSADMIN
can_do: [approve delegated items, lift lockdown via active delegation]
cannot_do: [lift lockdown without a live delegation record]
escalation: { domain: academics, ladder: [faculty, hod, vice_principal, principal],
  sla_target_hours: 24, escalate_to: [principal], delegate_allowed: true, requires_quorum: false }
evidence: [src/app/api/admin/lockdown/route.ts (vice_principal delegation lift)]

role_key: DEAN
title: "Dean"
category: academic
status: PARTIAL
# ... (dean: academic oversight; API surface shared with hod/principal)

role_key: CONTROLLER_EXAMINATIONS
title: "Controller of Examinations"
category: exam
status: PARTIAL
can_do: [examination workflow oversight]
evidence: [src/app/exam/*]

role_key: ADDL_CONTROLLER_ACADEMIC   # + ADDL_CTRL_RESULTS, ADDL_CTRL_AUTOMATION
title: "Additional Controller (Academic/Results/Automation)"
category: academic
status: PARTIAL
# three distinct role keys, each owning one slice; group them as a family
```

---

## GROUP B — Academic & Exam (T2)

```yaml
# ── HOD — department owner/approver ────────────────────────────────────────
role_key: HOD
title: "Head of Department"
category: academic
status: IMPLEMENTED
scope:
  departments: [own]                 # ABAC: resolved from users.department_id server-side
  blocks_or_gates: []
  desk_units: []
  map_access: static_wayfinding      # dept-scoped, no campus telemetry
accountability:
  stewards: [faculty]
  owners: [hod]                      # owns department academic data
  custodian: SYSADMIN
can_do:
  - view/approve within department (students, classes, attendance)
  - set class CR, exam review, schedule, workforce
  - escalate to OIE, 1-click approvals, circular recall
  - department student stats (auto-scoped, cannot bypass with ?department=)
cannot_do:
  - view other departments' data
  - approve institution-wide policy
escalation:
  domain: academics
  ladder: [faculty, hod, vice_principal, principal]   # LADDER.academics
  sla_target_hours: 24
  escalate_to: [vice_principal]
  delegate_allowed: false
  requires_quorum: false
evidence:
  - src/app/api/students/stats/route.ts (HOD auto-scope)
  - src/app/api/hod/dashboard/route.ts (WHERE department_id = $1)
  - src/lib/escalation-ladder.ts
```

```yaml
# ── FACULTY — academic steward/operator (class-scoped) ─────────────────────
role_key: FACULTY
title: "Faculty / Lecturer"
category: academic
status: IMPLEMENTED
scope:
  departments: [assigned]
  desk_units: [assigned_classes]
  map_access: static_wayfinding
accountability:
  stewards: [faculty]               # drafts: attendance, marks, materials
  owners: [hod]                      # approves within dept
  custodian: SYSADMIN
can_do:
  - take/amend/lock attendance, submit marks, propose internal exam
  - manage assigned-class students only
  - evaluations, mentees, study materials
cannot_do:
  - see students outside assigned classes
  - approve across department
escalation:
  domain: academics
  ladder: [faculty, hod, vice_principal, principal]
  sla_target_hours: 24
  escalate_to: [hod]
  delegate_allowed: false
  requires_quorum: false
evidence: [src/app/api/students/route.ts (class scoping), src/app/api/faculty/*]
```

```yaml
# ── EXAM FAMILY (oie, exam_branch, exam_superintendent, emo) ───────────────
role_key: OIE
title: "Officer in Charge, Examinations"
category: exam
status: PARTIAL
scope: { departments: [all], map_access: static_wayfinding }
accountability: { stewards: [exam_branch], owners: [controller_examinations], custodian: SYSADMIN }
can_do: [examination queue, respond to exam escalations]
escalation: { domain: exam, ladder: [exam_branch, exam_superintendent, vice_principal, principal],
  escalate_to: [exam_superintendent], requires_quorum: false }
evidence: [src/lib/escalation-ladder.ts (exam), src/app/(approver)/oie/*]

# exam_branch, exam_superintendent, emo follow the same exam ladder pattern.
```

---

## GROUP C — Hostel / Estate / Gate / Office Operations (T3)

```yaml
# ── OPERATOR — gate steward/operator ───────────────────────────────────────
role_key: OPERATOR
title: "Gate Operator"
category: hostel_estate
status: IMPLEMENTED
scope:
  blocks_or_gates: [own_gate]       # ABAC: users.gate_id
  desk_units: [own_desk]
  map_access: static_wayfinding
accountability:
  stewards: [operator]              # logs scans, manual entries
  owners: [supervisor]
  custodian: SYSADMIN
can_do: [log scans, manual entry, claim gate, register thumbprint, change mode*]
cannot_do:
  - change gate mode without step-up (POST /api/operator/mode requiresStepUp)
  - view other gates' logs
escalation:
  domain: gate
  ladder: [operator, supervisor, warden, principal]   # LADDER.gate
  sla_target_hours: 4
  escalate_to: [supervisor]
  delegate_allowed: false
  requires_quorum: false
evidence: [src/app/api/operator/*, src/lib/escalation-ladder.ts]

# ── WORKER (time-restricted operator) ──
role_key: WORKER
title: "Worker (Shift-Restricted)"
category: hostel_estate
status: PARTIAL
scope: { blocks_or_gates: [own_gate], shift: "Mon-Sat 06:00-22:00" }   # DEFAULT_WORKER_ACCESS_RULE
accountability: { stewards: [worker], owners: [caretaker, supervisor], custodian: SYSADMIN }
can_do: [entry/exit within shift window]
cannot_do: [act outside shift window (access-control time rule)]
escalation: { domain: gate, escalate_to: [supervisor] }
evidence: [src/lib/access-control.ts]

# ── SUPERVISOR — operational owner ──
role_key: SUPERVISOR
title: "Operations Supervisor"
category: hostel_estate
status: IMPLEMENTED
scope: { blocks_or_gates: [all], desk_units: [all], map_access: scoped_telemetry }
accountability: { stewards: [operator, worker], owners: [supervisor], custodian: SYSADMIN }
can_do:
  - guard posts CRUD, gate headcount/hardware-health, shift mgmt
  - change gate mode (POST /api/operator/mode, step-up)
  - narrow-scope lockdown → ACTIVE (campus-wide → PENDING_PRINCIPAL)
  - visitors: overstay, pre-register, watchlist
cannot_do: [campus-wide lockdown activation (needs principal co-sign)]
escalation: { domain: gate, ladder: [operator, supervisor, warden, principal],
  escalate_to: [principal], requires_quorum: false }
evidence: [src/app/api/supervisor/*, src/app/api/admin/lockdown/route.ts]

# ── CARETAKER / DEPUTY_WARDEN / HOSTEL_MANAGER / MESS_INCHARGE (estate cluster)
role_key: CARETAKER
title: "Caretaker (Hostel/Mess/ Maintenance)"
category: hostel_estate
status: IMPLEMENTED
scope: { blocks_or_gates: [assigned_hostel], desk_units: [mess, maintenance], map_access: static_wayfinding }
accountability: { stewards: [caretaker, worker], owners: [deputy_warden], custodian: SYSADMIN }
can_do: [duty roster, maintenance, mess, hostel complaints]
escalation: { domain: hostel, ladder: [caretaker, warden, deputy_warden, hostel_manager, principal],
  escalate_to: [deputy_warden] }
evidence: [src/lib/escalation-ladder.ts (hostel, mess), src/app/(approver)/caretaker/*]

# deputy_warden, hostel_manager, mess_incharge share the hostel/mess ladder;
# mess_incharge is in TIER.MESS_INCHARGE (can manage mess menu with principal/admin/sysadmin).
```

---

## GROUP D — Student / Family / Visitor / Alumni (T4)

```yaml
# ── STUDENT ──
role_key: STUDENT
title: "Student"
category: student
status: IMPLEMENTED
scope:
  departments: [own]
  blocks_or_gates: [own_hostel_block]   # ABAC: student_details.hostel_block
  desk_units: []
  map_access: static_wayfinding
  curfew: "21:30-06:00"                 # DEFAULT access rule (student)
accountability:
  stewards: [student]                   # self-service: own attendance, fees, disputes
  owners: [hod, parent]
  custodian: SYSADMIN
can_do: [view/confirm own attendance, marks, fees, mess opt-out, parent-visit request,
  curfew-acknowledge, facility feedback, emergency alert]
cannot_do:
  - confirm attendance for another student (STU-S1 — now self-scoped to auth.userId)
  - access other students' PII
escalation:
  domain: academics
  ladder: [faculty, hod, vice_principal, principal]
  sla_target_hours: 48
  escalate_to: [faculty]
  delegate_allowed: false
  requires_quorum: false
evidence: [src/app/api/student/* (self-scoped), src/lib/access-control.ts (curfew)]

# ── GUARDIAN / PARENT ──
role_key: GUARDIAN
title: "Guardian / Parent"
category: family
status: IMPLEMENTED
scope: { desk_units: [own_children] }   # ABAC: users.guardian_id / parent link
accountability: { owners: [guardian, parent], custodian: SYSADMIN }
can_do: [view own children's status/attendance/movement, submit pass/leave]
cannot_do: [view another family's children (parentId must === auth.userId)]
escalation: { escalate_to: [hod, parent-warden] }
evidence: [src/app/api/students/route.ts (parentId check)]

# ── VISITOR ──
role_key: VISITOR
title: "Visitor"
category: external
status: IMPLEMENTED
scope: { desk_units: [own_pass] }
accountability: { custodian: SYSADMIN }
can_do: [view own gate-pass status]
cannot_do: [anything beyond own pass]
evidence: [src/app/api/passes/* (self-scoped), src/app/visitor/*]
```

---

## GROUP E — Statutory Committees & Bodies (T0)

> **Status: REGISTERED as real role keys** (migration `20271207000001`, `roles.ts`,
> `role-meta.ts`). They are in `public.users.role` + `config_roles_registry`
> (`is_active = TRUE`), so a user *can be assigned* one. **But no API route,
> escalation-ladder entry, or `governance_matrix` row references them yet** —
> they are additive and grant no data access on their own. The per-role
> `can_do` / `escalation` below are the **intended contract**, wired in a
> follow-up. This is the safe half-step: identity exists, authority is still
> off until the guardrails land.

```yaml
# ── T0 statutory/advisory bodies (registered; behavior = follow-up) ────────
role_key: COUNCIL            # + SENATE, BOARD_OF_STUDIES, CURRICULAR_ADVISORY,
title: "University Council"  #   IQAC, ACADEMIC_AUDIT, ANTI_RAGGING_COMMITTEE,
category: governance        #   GRIEVANCE_COMMITTEE, TIMETABLE_COMMITTEE, ESTATE_COMMITTEE
status: REGISTERED          # role key + registry + role-meta exist; RBAC wiring pending
scope: { departments: [all], map_access: static_wayfinding }
accountability: { owners: [council], custodian: SYSADMIN }
can_do: [ratify institutional policy]        # INTENDED, not yet enforced
cannot_do: [day-to-day operations]
escalation: { is_top_of_hierarchy: true }

# NOTE: anti-ragging already has a config surface (/admin/anti-ragging-config)
# and src/lib/anti-ragging.ts; the committee role now exists to own it.
```

### What still needs wiring (follow-up, not done)

**`anti_ragging_committee` — DONE (commit `9c0433a3`):**
| Step | File | Status |
|------|------|--------|
| Per-API RBAC | `api/admin/anti-ragging-alert-config` (GET+PATCH, multi-role) | ✅ wired |
| Escalation entry | `escalation-ladder.ts` → `LADDER.anti_ragging` | ✅ wired |
| Domain | `permission-model.ts` → `anti_ragging` in `Domain`/`DOMAINS` | ✅ wired |
| Quorum row | `governance_matrix` | ⬜ (config is a settings write, not a governance_matrix action) |
| Console nav | `src/config/roles` | ⬜ |

  **grievance_committee — DONE (commits `33ac7575` + `9ff0f42b` + `1e5ba54c`):**
  | Step | File | Status |
  |------|------|--------|
  | Per-API RBAC | `api/complaints/route.ts` AUTHORITIES + `api/complaints/[id]/route.ts` isAuthority | ✅ wired |
  | Domain | `src/lib/permission-model.ts` → `grievance` in `Domain`/`DOMAINS` + `ROLE_DOMAINS` | ✅ wired |
  | Escalation entry | `src/lib/escalation-ladder.ts` → `LADDER.grievance` | ✅ `["grievance_committee","principal","sysadmin"]` |
  | Quorum row | `public.governance_matrix` `grievance_redressal_decision` (migration `20271222000002`) | ✅ step_up_quorum, 2-person `["grievance_committee","admin"]` |


 **8 remaining statutory committees — DONE admin-only (commit `1e5ba54c`):**
 Council, Senate, Board of Studies, Curricular Advisory, IQAC, Academic Audit,
 Timetable, and Estate & Establishment committees are wired:

 | Step | File | Status |
 |------|------|--------|
 | Per-API RBAC | — (no API surface yet) | ⬜ committee-key RBAC intentionally absent; admin-only |
 | Quorum row | `public.governance_matrix` (migration `20271222000002`) | ✅ web_1click, `eligible_roles=["admin"]` |
 | Escalation entry | `src/lib/escalation-ladder.ts` → 8 new `LADDER` domains | ✅ `["admin","principal","sysadmin"]` |
 | Domain | `src/lib/permission-model.ts` → `Domain` union + `DOMAINS` | ✅ |

 > Each committee's `governance_matrix` row is admin-operated (single-approver,
 > `web_1click`). The committee key is advisory — it does not appear in
 > `eligible_roles`. No API route grants committee-key RBAC because no
 > committee has a dedicated API surface yet; admin is the operator of record.
 > When a committee gets its own surface, its `governance_matrix` row should be
 > updated to add the committee key to `eligible_roles` (two-person quorum).

---

## Cross-Role Invariants (enforced by primitives)

| Invariant | Enforced by | Status |
|-----------|-------------|--------|
| Draft ≠ Approve ≠ Custody | 3-block accountability; `governance_matrix` | ✅ structural |
| Admin can't self-elevate to sysadmin | L-03 guard + 2nd-approval | ✅ FIXED |
| Campus lockdown = two-person | `PENDING_PRINCIPAL` rule | ✅ |
| High-risk mutation = step-up | `requiresStepUp` (fresh password <5 min) | ✅ |
| Every mutation = atomic outbox+audit+timer | `withOutboxTransaction` | ✅ |
| Escalation follows domain ladder | `nextActor()` in `escalation-ladder.ts` | ✅ |
| Custodian integrity = sysadmin | RLS-drift, break-glass, quorum | ✅ |
| Committee/statutory roles | — | ✅ REGISTERED (migration 20271207000001); anti_ragging + grievance RBAC+domain+ladder+quorum wired; 8 remaining admin-only quorum+domain+ladder wired (`1e5ba54c`) |
