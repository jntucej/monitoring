# RBAC Capabilities Matrix (Full 19-Role)

Canonical reference. Generated from `src/config/roles/*.ts` `capabilities[]`.
Each entry: `capability.id` — label — kind (security/ux) — when(ctx) predicate summary.

## Student
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| campus.entry | Enter campus | security | always |
| campus.exit | Exit campus | security | always |
| credential.view | See my credential/QR | security | always |
| movement.view | See my gate movement | ux | always |
| classes.view | See today's classes | ux | always |
| attendance.view | See my attendance | ux | always |
| day.out.request | Request a day out | security | isDayScholar |
| hostel.leave.apply | Apply for hostel leave | security | hosteller + in-campus |
| hostel.leave.view | See my leave status | ux | hosteller |
| curfew.view | See curfew | ux | hosteller |
| hostel.occupancy.view | See hostel room/block | ux | hosteller + in-campus |
| expected-return.view | See expected return | ux | hosteller-out-with-leave |
| overstay.view | See overstay/late state | security | overstay |
| return-gate.view | See which gate to return at | ux | hosteller-out-with-leave |
| mess.off.request | Request mess off | security | hosteller + in-campus |
| assignment.view | See my assignments | ux | always |
| mess.view | See my mess token | ux | always |
| marks.view | See my marks | ux | always |
| exams.view | See my exam schedule | ux | always |
| fees.view | See my fees | ux | always |
| scholarships.view | See my scholarships | ux | always |

## Guardian / Parent (inherited from guardian config)
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| guardian.child.status.view | View child's last-seen status | ux | always |
| guardian.child.movement.view | View child's gate movement | ux | always |
| guardian.child.attendance.view | View child's attendance | ux | always |
| guardian.child.mess.view | View child's mess balance | ux | always |
| guardian.pass.request | Request outing/home pass | security | always |
| guardian.pass.status.view | View pass clearance status | ux | always |
| guardian.visit.schedule | Schedule a visit | security | always |
| guardian.alerts.view | View curfew/emergency alerts | ux | always |
| guardian.contact.otp | Receive OTP/telephonic clearance | security | always |

*Parent reuses GUARDIAN_CONFIG capabilities verbatim; presentation overrides only.*

## Faculty
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| faculty.classes.view | View my assigned classes | ux | always |
| faculty.class.confirm | Confirm a class session | security | always |
| faculty.class.review | Review my class-session | security | always |
| faculty.roll.call | Take roll call | security | always |
| faculty.mark.amend | Amend attendance (if unlocked) | security | always |
| faculty.swap.request | Request swap/cancellation | security | always |

## HOD
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| hod.dept.view | View department roll-up | ux | always |
| hod.class.confirm.on_behalf | Confirm a faculty's class on behalf | security | always |
| hod.result.view | View department results | ux | always |
| hod.exam.approve | Approve exam coordination | security | always |

## Principal
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| principal.campus.view | View campus-wide roll-up | ux | always |
| principal.quorum | Two-person quorum (high-risk) | security | always |
| principal.class.confirm.on_behalf | Confirm a class on behalf | security | always |
| principal.approvals.view | View approval pipeline | ux | always |
| principal.emergency.command | Issue emergency commands | security | always |

## OIE
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| oie.candidate.view | View candidate attendance | ux | always |
| oie.exam.manage | Manage exam logistics | security | always |
| oie.hall.ticket.view | View hall-ticket gates | ux | always |
| oie.dispute.resolve | Resolve spot disputes | security | always |
| oie.result.publish | Publish results | security | always |

## Vice Principal
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| vp.bridge.flag | Flag item to Principal | ux | always |
| vp.bridge.view | View Principal bridge | ux | always |
| vp.notes.create | Annotate department/decision | ux | always |
| delegation.vp.view | View my delegations | ux | always |
| dashboard.live-classes.view | View live class state | ux | always |
| class.confirm.on_behalf | Confirm faculty's class on their behalf | ux | always |
| exam.coordination.view | View exam coordination | ux | always |
| hostel.aggregate.view | View hostel aggregate (no PII) | ux | always |

## Admin
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| campus.view | View campus overview | ux | always |
| gates.view | View gate status | ux | always |
| gates.manage | Manage gates & devices | security | always |
| users.manage | Manage users & roles | security | always |
| classes.manage | Manage classes & cohorts | security | always |
| attendance.view | View campus attendance | ux | always |
| attendance.amend | Amend locked attendance | security | always |
| complaints.view | View complaint queue | ux | always |
| complaints.route | Route complaints to owners | security | always |
| audit.view | View audit logs | security | always |
| policy.view | View active policies | ux | always |
| policy.draft | Draft policy changes | security | always |

## SysAdmin
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| fleet.view | View fleet posture | ux | always |
| cron.view | View cron jobs | ux | always |
| drift.view | View config drift | ux | always |
| drift.resolve | Resolve drift | security | always |
| users.manage | Manage all user roles | security | always |
| rbac.manage | Manage RBAC capabilities | security | always |
| audit.view | View full audit logs | security | always |
| policy.publish | Publish policy versions | security | always |
| outbox.view | View outbox & DLQ | security | always |
| llm.circuit | Toggle LLM circuit breaker | security | always |
| emergency.command | Issue emergency commands | security | always |
| retention.manage | Manage retention & archival | security | always |

## Operator
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| operator.scan | Scan pass at gate | security | always |
| operator.recent.view | View recent scans | ux | always |
| operator.status.view | View gate status | ux | always |
| operator.exception.log | Log gate exception | security | always |
| operator.cctv.view | View CCTV feeds | ux | always |
| operator.cctv.fault | Raise camera fault ticket | security | always |
| operator.manual-entry | Manual entry for valid pass | security | always |

## Supervisor
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| supervisor.shift.view | View shift status | ux | always |
| supervisor.shift.manage | Manage shifts & rosters | security | always |
| supervisor.gate.view | View gate wall (live) | ux | always |
| supervisor.team.view | View team on duty | ux | always |
| supervisor.handover.view | View handover status | ux | always |
| supervisor.handover.log | Log shift handover | security | always |
| supervisor.ticket.view | View open tickets | ux | always |
| supervisor.ticket.escalate | Escalate critical tickets | security | always |
| supervisor.cctv.view | View CCTV control room | ux | always |

## Deputy Warden
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| dw.curfew.view | View curfew status | ux | always |
| dw.curfew.manage | Manage curfew rules | security | always |
| dw.gate.view | View overnight gate log | ux | always |
| dw.incident.view | View hostel incidents | ux | always |
| dw.incident.ack | Acknowledge incidents | security | always |
| dw.pass.approve | Approve gate passes (warden step) | security | always |
| dw.occupancy.view | View hostel occupancy | ux | always |
| dw.escalate | Escalate to chief warden | security | always |

## Hostel Manager
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| hm.occupancy.view | View occupancy heatmap | ux | always |
| hm.occupancy.manage | Manage room allocations | security | always |
| hm.leave.view | View hostel leave queue | ux | always |
| hm.leave.approve | Approve hostel leave | security | always |
| hm.incident.view | View hostel incidents | ux | always |
| hm.incident.resolve | Resolve incidents | security | always |
| hm.mess.rebate.view | View mess rebate sync | ux | always |
| hm.escalate | Escalate to chief warden/deputy warden | security | always |

## Mess In-Charge
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| mess.eligibility.view | View mess eligibility reconciliation | ux | always |
| mess.menu.view | View today's menu | ux | always |
| mess.menu.manage | Set/update menu | security | always |
| mess.token.view | View token scan count | ux | always |
| mess.special.view | View special item orders | ux | always |
| mess.special.approve | Approve special items | security | always |
| mess.attendance.view | View meal attendance | ux | always |
| mess.rebate.view | View rebate sync | ux | always |

## Caretaker
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| caretaker.ticket.view | View ticket queue | ux | always |
| caretaker.ticket.create | Create maintenance ticket | security | always |
| caretaker.ticket.assign | Assign ticket to crew | security | always |
| caretaker.ticket.close | Close ticket after verification | security | always |
| caretaker.slal.view | View SLA timers | ux | always |
| caretaker.esc.view | View escalation status | ux | always |
| caretaker.evidence.view | View evidence/CCTV refs | ux | always |
| caretaker.emergency.view | View emergency alerts | ux | always |

## Staff
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| staff.duties.view | View my duty roster | ux | always |
| staff.duties.log | Log duty completion | security | always |
| staff.shift.view | View shift schedule | ux | always |
| staff.request.submit | Submit leave/maintenance request | security | always |
| staff.request.view | View my request status | ux | always |
| staff.mess.view | View mess status | ux | always |
| staff.incident.view | View open incidents | ux | always |

## Worker
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| worker.tasks.view | View my assigned tasks | ux | always |
| worker.tasks.complete | Complete task | security | always |
| worker.shift.view | View my shift | ux | always |
| worker.handover.view | View handover status | ux | always |
| worker.handover.log | Log handover | security | always |
| worker.ticket.view | View my tickets | ux | always |

## Visitor
| Cap ID | Label | Kind | When |
|--------|-------|------|------|
| visitor.pass.view | View my pass/QR | ux | always |
| visitor.visit.countdown | View visit countdown | ux | always |
| visitor.host.view | View my host & gate info | ux | always |
| visitor.campus.wayfinding.view | View static campus wayfinding | ux | always |
| visitor.check-in | Check in at gate | security | always |

## Roles without explicit capability arrays (use graphite baseline + withAuthorization guards)
- **Exam Branch** — exam logistics only; enforced via `withAuthorization` in API layer
- **Exam Superintendent** — same
- **EMO** (Estate Manager / Office) — same
- **Dean** — academic governance; enforced via API
- **Controller Examinations** — same
- **Addl Controller Academic / Results / Automation** — same
- **Hostel (legacy)** — re-export of hostel_manager
- **Chief Warden** — inherits deputy_warden capabilities + escalation

> These roles are enforced at the API boundary (`withAuthorization`/`withAdminMutation`)
> rather than in the client projection. The client UI hides routes based on the
> manifest, not on capability arrays, so these roles can stay presentation-only
> until their specific UX needs diverge enough to warrant a config entry.

## Executive Authority Boundaries (live enforcement, verified 2026-12-27)

The capability rows above are *grants*. The entries below document where a
grant's **method or scope is narrower than the capability label suggests**.
These are enforced in the live route handlers, not in the capability matrix.

### Principal (`principal`)

| Boundary | Live rule | Enforced in |
|----------|-----------|-------------|
| Emergency command (lockdown) | **PATCH-only approval**: `PATCH /api/admin/lockdown` is principal-only + step-up re-auth. Principal *initiates* via POST (activates immediately) and *lifts* via DELETE (principal, or delegated vice_principal with an active non-expired delegation, or sysadmin break-glass — all step-up). GET is console-listing only. Do not infer unrestricted GET/POST/DELETE command access. | `src/app/api/admin/lockdown/route.ts` |
| Mess serving | `/api/mess/serve` is `operator / mess_incharge / admin / sysadmin` only — **not** Principal and not Vice Principal. The Principal's mess authority is governance (committee signoff, `/api/mess/*` committee endpoints via `TIER.MESS_INCHARGE`), not counter operations. | `src/app/api/mess/serve/route.ts` |
| Quorum signing | Two-person quorum is never simulated: a second, distinct approver must co-sign (`/api/principal/quorum/sign`); the agent must not fabricate quorum satisfaction. | `src/app/api/principal/quorum/sign` |
| Ops dev-harness | `/api/ops/harness` is reserved to the 4 `/ops` roles (`mess_incharge`, `caretaker`, `supervisor`, `worker`) and each catalog mutation is additionally reserved to its own role (per-mutation gate, denials audited as `OPS_HARNESS_DENIED`). Principal / Vice Principal / any other role are denied — seniority grants nothing here. | `src/app/api/ops/harness/route.ts` |

### Vice Principal (`vice_principal`)

| Boundary | Live rule | Enforced in |
|----------|-----------|-------------|
| Canonical role value | `ROLES.VICE_PRINCIPAL = "vice_principal"`. The legacy `"vp"` string is not a role and was removed from all route guards (8 class-sessions/assignments routes; regression suite `tests/unit/vp-role-authz.test.ts`). No alias exists — do not reintroduce one. | `src/lib/roles.ts` |
| `class.confirm.on_behalf` | Granted to `hod / vice_principal / principal / admin / sysadmin` on the 8 class-sessions + assignments routes (declared in `vice.yaml`). | those routes |
| Lockdown lift | A Vice Principal may lift an active lockdown **only** while an active, non-expired delegation is on record (re-checked at execution time; otherwise 403 with a delegation-specific message). | `src/app/api/admin/lockdown/route.ts` |
| Bridge | `POST /api/vp/bridge` (flag to Principal) is `vice_principal / admin / sysadmin`; `GET /api/vp/bridge` (view) adds `principal`. Principal-side receive/respond is `/api/principal/inbound[/respond]`. | `src/app/api/vp/bridge/route.ts` |
| Academic status | VP is an approver on `/api/academic-status/pending` (two-person rule: maker ≠ checker). | `src/app/api/academic-status/pending/route.ts` |

### Shared executive surfaces

`/api/principal/dashboard` and the `TIER.APPROVER` governance routes
(`/api/governance/actions[/sign]`) are shared: Principal, Vice Principal,
Admin, Sysadmin. Shared does **not** mean unrestricted — every method's role
guard is the authority source, and the agent's tool gateway resolves each role's
capability set independently per session.
