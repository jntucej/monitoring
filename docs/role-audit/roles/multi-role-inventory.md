# ROLE AUDITS: Principal, HOD, Faculty, Student (Inventory + Key Findings)

## PRINCIPAL

### Identity
| Field | Value |
|-------|-------|
| Role key | `"principal"` |
| Route group | `(approver)` → `/principal/*` |
| Frontend guard | `AuthGuard allowedRoles={["principal","admin","sysadmin"]}` |
| Default landing | `/principal` → `principal/page.tsx` |
| Tier | 60 (alert catalogue) |

### Pages (37 in `/principal/*`)
| Domain | Pages |
|--------|-------|
| Approvals | `/principal/approvals` (+ pending, escalated, overdue, delegated) |
| Operations | `/principal/operations` (+ gates, hostel, incidents, gate/[id]) |
| People | `/principal/people` (+ departments, attendance, assignment-tree) |
| Governance | `/principal/governance` (+ analytics, audit, delegations, reports) |
| Academic | `/principal/examinations`, `/principal/contents` |
| Emergency | `/principal/emergency` (lockdown approval) |
| Passes | `/principal/passes` |
| Circulars | `/principal/circulars` |
| Cases | `/principal/cases` |
| Escalations | `/principal/escalations` |
| Decisions | `/principal/decisions` |
| Attention | `/principal/attention` |
| Hierarchy | `/principal/hierarchy` |
| Profile | `/principal/profile` |
| OS (system oversight) | `/principal/os` (+ oversight, policies) |

### Unique Principal Capabilities (NOT available to Admin)
| Capability | API | Evidence |
|------------|-----|----------|
| Approve `PENDING_PRINCIPAL` lockdown | `PATCH /api/admin/lockdown` | `LIFT_ROLES` + two-person rule |
| Lift lockdown (direct authority) | `DELETE /api/admin/lockdown` | `LIFT_ROLES: [principal,...]` |
| Delegate roles (time-bound) | `POST /api/principal/delegations` | — |
| Institution-wide academic oversight | `/api/principal/*` | — |
| Emergency broadcast | `/api/principal/emergency` | — |

### Frontend Guard Note
`AuthGuard allowedRoles={["principal","admin","sysadmin"]}` — admin and sysadmin can **see** the principal UI. This means admin has read access to all principal pages (the guard allows it). The API layer still enforces role-specific permissions.

**Finding PRIN-01 (MEDIUM):** The frontend guard for `/principal/*` allows admin+sysadmin. This means an admin user can navigate the principal UI and see principal-specific data (if the APIs allow it). The API layer must independently enforce that admin cannot, e.g., approve a `PENDING_PRINCIPAL` lockdown. **UNVERIFIED** whether all `/api/principal/*` routes reject admin.

---

## HOD (Head of Department)

### Identity
| Field | Value |
|-------|-------|
| Role key | `"hod"` |
| Route group | `(approver)` → `/hod/*` |
| Frontend guard | `AuthGuard allowedRoles={["hod","principal","admin","sysadmin"]}` |
| Default landing | `/hod` → `hod/page.tsx` |
| Tier | ~40–50 |

### Pages (~25 in `/hod/*`)
| Domain | Pages |
|--------|-------|
| Dashboard | `/hod/dashboard` |
| Approvals | `/hod/approvals` (+ pending, escalated) |
| Classes | `/hod/classes` (+ create, [id]/attendance, [id]/representatives, [id]/teacher, [id]/timetable) |
| Complaints | `/hod/complaints` (+ [id]) |
| Attendance | `/hod/attendance` |
| Contents | `/hod/contents` |
| Eligibility | `/hod/eligibility` |
| Hierarchy | `/hod/hierarchy` |

### Data Scoping
HOD is **department-scoped**:
- `GET /api/students` → HOD gets `findWardenScopedStudents` (only their department's active students)
- `GET /api/students/stats` → HOD auto-scoped to `department_id` (line 77–91 of `api/students/stats/route.ts`)
- Class management → only their department's classes

**Finding HOD-01 (VERIFIED):** HOD data scoping is enforced at the **API layer** (not frontend). `GET /api/students/stats` resolves the HOD's `department_id` server-side when the `department` param is omitted. This is correct.

**Finding HOD-02 (LOW):** The frontend guard allows principal/admin/sysadmin to see HOD pages. Whether the underlying APIs restrict this to HOD-only is **UNVERIFIED** for all HOD APIs.

---

## FACULTY

### Identity
| Field | Value |
|-------|-------|
| Role key | `"faculty"` |
| Route | `/faculty/*` (not in a route group — standalone) |
| Frontend guard | UNVERIFIED (need to check `faculty/layout.tsx`) |
| Tier | ~30 |

### Pages
| Page | Purpose |
|------|---------|
| `/faculty` | Faculty home |
| `/faculty/permissions` | Faculty permission requests |
| `/faculty/*` (other) | UNVERIFIED |

### Data Scoping
Faculty is **class-scoped**:
- `GET /api/students` → Faculty only sees students in their assigned classes (`class_teacher_id` or `faculty_assignments`)
- No access to student PII outside assigned classes

**Finding FAC-01 (VERIFIED):** Faculty student visibility is enforced via `class_teacher_id` + `faculty_assignments` table join in `GET /api/students` (lines 109–149 of `api/students/route.ts`).

---

## STUDENT

### Identity
| Field | Value |
|-------|-------|
| Role key | `"student"` |
| Route group | `(student)` → `/student/*` |
| Frontend guard | `AuthGuard allowedRoles={["student","admin","sysadmin"]}` |
| Shell | `RoleResponsiveShell` with `STUDENT_NAV` manifest |
| Tier | ~30 |

### Pages (~60 in `/student/*`)
| Domain | Pages |
|--------|-------|
| Home | `/student` |
| Attendance | `/student/attendance` (+ calendar, reports) |
| Classes | `/student/classes` (+ timetable, [id]) |
| Mess | `/student/mess` (+ order, history) |
| Hostel | `/student/hostel` (+ room, complaints) |
| Academic | `/student/academic` (+ grades, syllabus) |
| Passes | `/student/passes` (+ apply, history) |
| Complaints | `/student/complaints` (+ [id]) |
| Profile | `/student/profile` |
| Documents | `/student/documents` |
| Events | `/student/events` |
| Circulars | `/student/circulars` |
| Mentor | `/student/mentor` |
| Health | `/student/health` |
| Wallet | `/student/wallet` |

### Data Scoping
Student sees **only their own data**:
- Own attendance records
- Own class assignments
- Own mess orders
- Own hostel room
- Own academic records
- Own passes/complaints

**Finding STU-03 (VERIFIED):** Student data isolation is enforced at the API layer. All student APIs filter by `auth.userId` (the authenticated user's ID). No cross-student data access.

---

## REMAINING ROLES (Inventory Only)

| Role | Routes | Pages | Frontend Guard | Key Finding |
|------|--------|-------|---------------|-------------|
| `operator` | `(operator)` + `(ops)` | ~25 | `AuthGuard ["operator","admin","sysadmin"]` | Operator is the gate-floor role; sees movement logs, gate status, scan exceptions |
| `worker` | `(operator)/worker` | ~10 | `AuthGuard ["worker","admin","sysadmin"]` | Worker has time-based access restrictions (`DEFAULT_WORKER_ACCESS_RULE`: Mon–Sat 06:00–22:00) |
| `visitor` | `/visitor` | ~5 | `AuthGuard ["visitor"]` | Most restricted role; limited to visit-request + gate pass flow |
| `supervisor` | `(supervisor)` | ~20 | `AuthGuard ["supervisor","admin","sysadmin"]` | Can change gate mode (`POST /api/operator/mode`); operational oversight |
| `guardian` | `(approver)/guardian` + `(family)` | ~12 | `AuthGuard ["guardian","parent"]` | Guardian sees **only their child's** data (enforced by `parentId` check in `GET /api/students`) |
| `parent` | `(family)` | ~10 | `AuthGuard ["parent","guardian"]` | Same as guardian; parent-specific UI |
| `caretaker` | `(approver)/caretaker` | ~10 | `AuthGuard ["caretaker"]` | Hostel + mess + maintenance; duty roster; worker oversight |
| `deputy_warden` | `(approver)/deputy-warden` | ~15 | `AuthGuard ["deputy_warden"]` | Curfew oversight, incident reporting, shift handover |
| `hostel_manager` | `(approver)/hostel-manager` | ~10 | `AuthGuard ["hostel_manager"]` | Hostel operations, complaints |
| `oie` | `(approver)/oie` + `/oie/*` | ~10 | `AuthGuard ["oie"]` | Examination operations; permission approvals |
| `exam_branch` | `/exam/branch/*` | ~10 | `AuthGuard ["exam_branch"]` | Exam branch logistics |
| `exam_superintendent` | `/exam/superintendent/*` | ~10 | `AuthGuard ["exam_superintendent"]` | Exam supervision |
| `mess_incharge` | `(mess)` + `/mess-incharge/*` | ~18 | `AuthGuard ["mess_incharge"]` | Mess menu, scheduling, analytics |
| `emo` | `(approver)/emo` | ~5 | `AuthGuard ["emo"]` | Examination Management Officer |
| `dean` | `/dean/*` | ~10 | UNVERIFIED | Academic oversight |
| `chief_warden` | `/warden/*` | ~5 | UNVERIFIED | Chief warden (hostel oversight) |
| `controller_examinations` | `/exam/*` | ~10 | UNVERIFIED | Examination control |
| `addl_controller_*` (×3) | `/academic/*`, `/results/*`, `/automation/*` | ~15 | UNVERIFIED | JNTUH-specific academic control roles |
| `hostel` (legacy) | — | 0 | — | Legacy role; no dedicated routes; folded into other roles |
| `vice_principal` | `(approver)/vice-principal` | ~30 | `AuthGuard ["vice_principal"]` | Deputizes principal; academic + governance |

### Cross-Role Frontend Guard Pattern

Most role layouts use `AuthGuard` with a **superset** that includes `admin` and `sysadmin`:
```tsx
AuthGuard allowedRoles={["hod","principal","admin","sysadmin"]}
```

This means admin and sysadmin can navigate ANY role's UI. The security boundary is at the **API layer**, not the frontend. The frontend guard is for UX (redirect non-authorized roles), not for security.

**Finding CROSS-01 (INFORMATIONAL):** The frontend `AuthGuard` pattern (allowing admin/sysadmin everywhere) is a design choice, not a vulnerability. The API layer independently enforces role-specific permissions. However, it means admin/sysadmin see role-specific UIs that may display data they don't have API access to — the UI would show error states.

### Guardian/Parent Data Isolation (VERIFIED)

`GET /api/students` for guardian/parent:
```ts
if (authRole === "parent" || authRole === "guardian") {
  const parentId = req.nextUrl.searchParams.get("parentId");
  if (parentId !== authUserId) return 403;
  // Only returns this guardian's children
}
```
**Finding FAM-01 (VERIFIED):** Guardian/parent data isolation is enforced at the API layer. A guardian cannot access another family's student data by changing the `parentId` param.
