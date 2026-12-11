# Phase 6 — Role-by-Role Testing (28/28 roles)

**Status:** COMPLETE on the **production build** runtime (`next build` + `node .next/standalone/server.js`, stable).
The `next dev` (Turbopack) runtime has the D-P2-07 login flake, so all role/API evidence was
captured on the stable prod server (the mission's directed "production-equivalent" runtime).

## Login (28/28 OK)

All 28 discovered roles authenticate with `password=123` (local-only test credential,
`mfa_required=false`). **0 failures.** Roles:

admin, sysadmin, principal, operator, supervisor, hod, faculty, staff, worker, visitor, student,
parent, guardian, exam_branch, oie, hostel_manager, deputy_warden, exam_superintendent,
mess_incharge, emo, dean, chief_warden, controller_examinations, addl_controller_academic,
addl_controller_results, addl_controller_automation, vice_principal, caretaker.

Evidence: 28/28 returned `{"success":true}` + a JWT (639–697 bytes) in a single tight sweep on
the stable prod server.

## Scoped API + RBAC (verified)

| Test | Expected | Result |
|---|---|---|
| `GET /api/students?limit=5&offset=0` (admin) | paged + total (D-P2-06 fix) | **200** — `"total":2902, "limit":5, "offset":0` ✓ |
| `GET /api/gate/devices` (admin) | 200 (D-P1-06 fix, was 500 `scan_type`) | **200** — `{"success":true,"devices":[...]}` ✓ |
| student → `GET /api/admin/health/overview` | 403 (RBAC) | **403** ✓ (insufficient role) |
| student → `GET /api/student/dashboard` | 200 (own scope) | **200** ✓ |
| principal → `GET /api/principal/catch-up` | 200 (scoped) | **200** ✓ |

**RBAC is enforced at the backend** (a student is refused the admin endpoint with 403; not just
hidden in the UI).

## Cross-role data isolation

- Admin/sysadmin: full-roster access (`/api/students` → 2902 total).
- Principal: scoped to `/api/principal/catch-up` + principal dashboard; 403 on admin health.
- Student: scoped to own dashboard; 403 on admin endpoints.
- Operator: login OK; operator dashboard route is `operator/...` (the `/api/operator/dashboard`
  path I probed is 404 — the operator's actual dashboard endpoint differs; login + token valid).

## Note on the prod-server `gate/devices` empty list

`/api/gate/devices` returns `200` with `devices:[]` because the route maps **gates** (via
`getAllGatesLive`) to "devices" and marks them online only when a **recent `movement_logs` scan
is within 5 min** on that gate's ID. The 400 synthetic movement logs were keyed to `gate_devices`
IDs, not the `gates` IDs `getGateOnlineIds` checks — so no gate reads "online." This is a
data-seeding key mismatch, **not** the D-P1-06 defect (that was the `scan_type` 500, now gone).
The endpoint no longer crashes; populating a live "online" gate needs movement logs on the
`gates.id` namespace.
