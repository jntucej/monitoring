# UniversityOS / Gate — Role, Allocation & Data-Management Blueprint

**Audience:** admin-level operators (the people who are "out" of the detail).
**Source of truth:** live `gate_monitor` DB (2026-12-25) + current code.
**Principle:** we only surface what each role needs; *all data entry happens through the agent*, never free-form admin forms.

---

## 1. Roles we have (live counts)

| Role | Count | Status |
|---|---|---|
| Student | 1,534 (CURRENT) | linked to class (1,524 grouped) |
| Faculty | 22 | 7/22 have department, 0/22 in profiles, 2/22 in classes |
| HOD | 11 | exist as users, but **0 appointment rows** (gap) |
| Warden / Deputy-warden | 0 / 2 | warden role unused; deputy_warden ×2 |
| Hostel manager | 2 | |
| Mess in-charge | 1 | |
| Caretaker | 1 | |
| Operator | 2 | |
| Supervisor | 1 | |
| Staff | 3 | |
| Parent / Guardian | 1,175 users, **0 verified `guardian_links`** |
| Admin | 1 | |
| Sysadmin | 6 | |

## 2. Roles / allocations we still need to add

1. **HOD appointments** (the critical one)
   - 9 departments have **no active HOD appointment** (`appointments.appointment_type='hod'` is empty). HOD users exist but nothing links them to a department scope.
   - Action: create 9 `appointments` rows (one per dept, `scope_type=department`, `scope_id=<code>`, `status=active`), each pointing at the right HOD user. **This is data-entry → agent does it from the HOD mapping you provide (dept → HOD name/roll).**
2. **Faculty → department + profiles**
   - 15 faculty have no `department_id`; 20 have no `faculty_profiles` row (display name/qualifications). Agent-fills from your faculty CSV.
3. **Faculty → class assignments** (27 of 29 classes)
   - Only CSE 3A + IT 3A have subject-faculty rows. Need per-class subject mapping (which faculty teach which subjects in which class) → agent assigns in bulk from your schedule sheet.
4. **Timetables** (27 of 29 classes)
   - HOD wires each class's periods after faculty exist. We already have the mechanism (IT 3A is the template: 36 periods, room 1114, w.e.f. 07-12-2026).
5. **Guardian links** (1,424 students with no `guardian_id`; 0 verified `guardian_links`)
   - Needed for the leave/approval chain. Agent creates `guardian_links` (student→parent user) from your roster + parent CSV; verification (OTP) is a legit user step, not agent-forged.
6. **Hosteller rooms** (6 hostellers, 1 room B-101; 5 have no `room_id`)
   - Assign beds in `hostel_rooms` + `hostel_room_allotments`. Agent-fills from hostel sheet.
7. **Warden appointment** — `warden` role has 0 users; hostel operations need a warden (or map to deputy_warden). Confirm which account is the warden.

## 3. The pending-allocation register (what we track & auto-resolve)

Each item is a **gap** that (a) blocks a workflow and (b) auto-notifies the accountable role. These are the `block_key`s the system monitors:

| Gap (block_key) | Count | Accountable | Unblocks |
|---|---|---|---|
| `gap-hod-<dept>` | 9 | dept HOD, else sysadmin | timetable config, approvals |
| `gap-faculty-<class>` | 27 | HOD + admin | attendance/marks |
| `gap-timetable-<class>` | 27 | HOD | student timetable, attendance |
| `gap-unclassified-students` | 9 | admin | class grouping |
| `gap-guardian-<student>` *(new)* | 1,424 | parent + warden | leave/approval chain |
| `gap-room-<student>` *(new)* | 5 | warden | hostel curfew, occupancy |

**Auto-resolve behaviour:** detection is `NOT EXISTS` against live data, so the moment an HOD is appointed / faculty assigned / timetable published, that notification stops firing on the next run. Re-runs are deduped (`block_key`) — no spam.

## 4. Dashboards & how to assign them

Role → dashboard mapping (default landing = `getDefaultRouteForRole`):

| Role | Dashboard | Surface |
|---|---|---|
| Admin | `/admin/overview` (Command Center) | services/containers/db/alerts live |
| Sysadmin | `/admin` → `/admin/overview` | same, plus `/sysadmin` console |
| HOD | `/hod/dashboard` | approvals, their dept |
| Principal | `/principal/approvals` | escalation queue |
| Faculty | `/faculty` | my-classes, upcoming, attendance |
| Student | `/student` | timetable, attendance, hostel |
| Parent/Guardian | `/guardian` | child activity, leave ack |
| Supervisor | `/supervisor` | live gates, shifts, handover |
| Operator | `/operator` | gate desk |

**Assignment model:** dashboards are *derived from role + scope*, not hand-set. A user gets a dashboard by having the role (`user_roles`) + the scope assignment (`user_assignments`/`appointments`). The workspace switcher (built this session) lets dual-role users flip between e.g. Student ↔ Sysadmin. **So "assigning a dashboard" = granting the role + scope; we never hand-pick a page.**

For operators who are "out": the only dashboard they need is the **accountability board** — see §5 (it shows the gap register, not the raw data).

## 5. The agent page (LLM-assisted data entry) — what we have vs. need

**Already exists:**
- `/sysadmin/agent-command-center` + `/api/agent/*` (llm-circuit, vision, manifests) — agent runtime
- CSV import + validation: `/api/admin/imports/{students,staff}/{validate,commit}`, `/api/v1/identity/provisioning/imports/{validate,preview,commit}`, hostel import wizard, curriculum import
- The validate step returns field-level errors = your "validation form / gaps sheet"

**The loop you described is exactly this pipeline:**
```
you give the data (sheet/CSV)
   → agent validates (schema + gaps) → shows you ONLY the missing fields
   → you/agent fill just those → agent commits (deduped, idempotent)
   → auto-wires (class_id, rosters, appointments, guardian_links, rooms)
   → notifications to the accountable roles (gap cleared / still open)
```

**What's missing (the agent page):** a single screen where the operator pastes/uploads the data for a category (HOD map, faculty schedule, guardian map, hostel beds), the agent (a) runs the existing validate endpoint, (b) renders the gap fields, (c) commits via the existing commit endpoint, (d) fires the §5 gap-cleared notifications. No new workflow — it's a thin UI over the endpoints above + the §2 wiring.

## 6. Notification model (when data lands)

- **Gap opened** → notify accountable role (HOD, else sysadmin) — already done for classes/depts.
- **Gap cleared** (HOD appointed / faculty in / timetable published / guardian verified) → notify the same role "resolved" + the downstream owner (e.g. "your class CSE 3A is now attendance-ready").
- **Approval chain events** (leave: DRAFT → WARDEN_APPROVED → PARENT_ACKNOWLEDGED → GATE_ISSUED) → parent + warden + gate operator each get their event (already in `leave_requests` status flow).
- **Absence with active leave** → HOD "leave-covered" alert (already in attendance/take).

All notifications carry a `block_key` + structured `data` JSON so the operator can click through to the fix.

## 7. Additional gaps I found while auditing

- **`subjects` table is tiny (10 rows)** and only IT subjects (SE/ADA/IS/ES/DEE/IDS + labs). Other 7 branches have no subject definitions → faculty-assignment for their classes is blocked until subjects exist per branch.
- **0 `appointments` rows** of any kind (no HOD, no dean) — the appointment layer is unused; HOD scope currently resolves from `user_roles` only.
- **2 stale delegations** (HOD→CSE, deputy_warden→boys_hostel, both expired Nov 2026) — no active delegation coverage.
- **`class_rosters.section_id`** was pointing at a stale class id; now nullable (real join is `student_id`).
- **Faculty `user.department_id` is a code string**, 15/22 empty — needs the faculty-department CSV.
- **No warden user** — hostel approvals (warden_approve step) have no actor.

---

## Decisions I need from you (then the agent page + wiring is one build)

1. **HOD map** — 9 depts → which HOD (name/roll) each. (I create the `appointments`.)
2. **Faculty schedule** — per class, which faculty teach which subjects (or: "assign all branch faculty evenly, agent proposes, you approve").
3. **Guardian map** — do you have student→parent phone/email? (CSV; agent creates `guardian_links`, OTP verify stays with the parent.)
4. **Hostel beds** — which 5 hostellers get which room/bed.
5. **Subjects per branch** — give me the subject list per branch (agent seeds `subjects` + faculty-assignments in bulk).
6. **Confirm the agent page scope** — one screen covering items 1–5 (validate→fill-gaps→commit→notify), using the existing import/validate/commit endpoints + LLM circuit for the "fill the gaps" assist.

Give me 1–5 (even partial), and I'll build the agent page + the bulk wiring and hand you the gap-cleared notification set.
