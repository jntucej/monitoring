# Route Inventory (curated)

Full machine-generated list: `ROUTE_INVENTORY.full.md` (525 pages).
Regenerate with the discovery snippet in `DECISIONS.md` after route changes.

## Totals
- Pages: **525**
- Layouts: **44**
- API route handlers: **899**
- `loading.tsx`: 9 · `error.tsx`: 10

## By group
| Group | Pages | Notes |
|---|---:|---|
| `(approver)` | 185 | Not one persona — 14 sub-roles sharing one layout |
| `(sysadmin)` | 92 | Platform/observability/security/config |
| `(admin)` | 76 | Institution management |
| `(student)` | 53 | Student self-service |
| `(root)` | 51 | Auth/public/shared surfaces |
| `(operator)` | 23 | Gate operator + worker |
| `(supervisor)` | 22 | Shift/gate supervision |
| `(mess)` | 17 | Mess operations |
| `(family)` | 2 | Guardian/parent |
| `(ops)` | 2 | Ops console |
| `(home)` | 1 | Landing |
| `(person)` | 1 | Person profile |

## `(approver)` sub-roles (important IA finding)
| Sub-role | Pages |
|---|---:|
| principal | 35 |
| vice-principal | 25 |
| faculty | 20 |
| oie | 17 |
| deputy-warden | 15 |
| guardian | 15 |
| hod | 14 |
| hostel-manager | 12 |
| staff | 12 |
| caretaker | 8 |
| emo | 4 |
| hostel | 4 |
| exam | 3 |
| permissions | 1 |

The group is really **14 distinct products** sharing a shell. Treat each sub-role as
its own workspace during redesign; do not flatten them into one nav.

## `(student)` segments (53)
mess 6 · notifications 3 · complaints 3 · profile-security 2 · profile 2 ·
permissions 2 · passes 2 · then singletons: sos, services, scholarships,
request-tracking, recap, qr, pass-application, my-events, mess-bill, marks, library,
leave-requests, knowledge, id, hub, history, gate-pass, fees, exams, dashboard,
coordinator, class-requests, class-dashboard, campus, calendar, bridge, attendance-
calendar, attendance, assignments, anti-ragging, activity, achievements, …

## `(admin)` hot clusters
analytics 7 · mess 5 · profile 4 · students 3 · gates 3 · staff 2 · sms 2 ·
faculty 2 · complaints 2 · attendance 2 · then ~35 singletons (settings, roles,
permissions-policies, institutional-configuration, hierarchy, lockdown, passes,
parents, visitors, users, subjects, workers, sessions, health, reports, …).

## `(sysadmin)` hot clusters
monitoring 6 · mess 5 · alumni 4 · security 2 · health 2 · alerts 2 · then ~50
singletons (webhooks, system, support, subjects, students, staff, sms, sessions,
scheduling, runbooks, roles, retention-policies, reports, redis-worker, reasons,
promotions, policy-console, people, parents, notifications, navigation, maintenance,
kernel-health, jobs, integrations, infrastructure, hostel-tickets, governance, …).

## Suspected redundancies / dead links (to verify in Phase Two)
- Duplicate `WeekBar` implementations: `supervisor/_shared`, `hod/_shared`,
  `principal/_shared`, `vice-principal/_shared`.
- Duplicate `StatCard` (2) and `SectionCard` (3) implementations across role folders.
- `(approver)` has role folders that also exist as standalone groups
  (e.g. faculty/principal/hod pages under both `(approver)` and elsewhere) — verify
  which is canonical before consolidation.
- Root-level `campus`, `chat`, `mess`, `exam`, `settings`, `profile`, `security`
  coexist with route-group versions — verify overlap.

> Verification status: counts are exact; redundancy/dead-link rows are **hypotheses**
> pending Phase Two confirmation. Do not delete routes until confirmed.
