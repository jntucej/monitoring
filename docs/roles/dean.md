# Dean — how it works

## Overview
The Dean role at JNTUH CEJ encompasses senior executive academic and student governance, aligning primarily with the Associate Dean (Academics) and Associate Dean (Student Affairs). The role provides an institutional oversight bridge sitting between departmental Heads of Departments (HODs) and the Principal.

In the institutional escalation and approval structure, the Dean exercises senior oversight over academic integrity, student discipline, and academic status modifications. The Dean serves as an essential approver in the **two-person approval chain** required for critical student standing updates—such as approving a `DEBARRED` or `SUSPENDED` status initiated by an HOD or the Chief Warden. A student flagged for severe misconduct or chronic shortage cannot be permanently debarred by an HOD alone; the decision requires Dean or Principal sign-off, which immediately locks gate permissions and examination eligibility.

The Dean also has access to campus-wide governance, system administration reports, and academic status consoles.

## Pages & workflows

### 1. Academic Standing & Status Governance
* **Academic Status Console (API: `/api/academic-status`):** The Dean reviews students flagged for disciplinary actions, attendance shortages, or academic disqualifications. Note: the Dean is a **DB-only role** with no dedicated UI console — all actions are performed through API calls and shared admin/sysadmin surfaces.
* **Two-Person Debarment Chain:** When an HOD flags a student as debarred in their department, or when the Chief Warden escalates a major hostel violation, the record enters the pending academic status queue. The Dean inspects the case history, evidence, and HOD notes before co-signing the final debarment order.

### 2. Institutional Compliance & Oversight
* **Governance & Delegation Audits:** Reviews institutional delegations and cross-departmental academic policies.
* **Campus Safety & Disciplinary Coordination:** Tracks safety alerts, anti-ragging incident reports, and student welfare grievances requiring college-level intervention.

## Key API endpoints

| Endpoint | Method(s) | What it does |
|---|---|---|
| `/admin/overview` | `GET` | Fetches institutional health, student population statistics, and governance summaries. |
| `/admin/audit-logs` | `GET` | Queries tamper-evident institutional audit logs across all departments and roles. |
| `/admin/alerts` | `GET,POST` | Retrieves system-wide alerts, safety incidents, and disciplinary warning flags. |
| `/admin/anti-ragging-alert-config` | `GET,PATCH` | Inspects and configures campus anti-ragging alert thresholds and notification matrices. |
| `/admin/exceptions` | `GET` | Reviews academic and administrative gate access exceptions granted campus-wide. |
| `/admin/governance/compliance/overview` | `GET` | Provides NAAC/NBA compliance and regulatory adherence reporting views. |
| `/admin/lockdown` | `DELETE,GET,POST` | Reviews active emergency lockdown statuses and campus containment states. |
| `/admin/permission-policies` | `GET` | Inspects global permission rules governing passes, curfews, and gate policies. |
| `/admin/reports` | `GET,POST` | Generates institutional reports on student discipline, attendance, and governance. |
| `/admin/safety/overview` | `GET` | Compiles campus safety, security breach, and emergency response statistics. |
| `/admin/student-representatives` | `GET,POST` | Manages formal student council and representative records. |
| `/auth/session` | `GET` | Revalidates Dean session and active JWT claims against the authentication server. |

## Data flow
1. **Disciplinary Flagging:** An incident occurs (e.g., severe hostel violation or academic malpractice). The HOD or Chief Warden flags the student for status change via `/api/academic-status` (moving status to `PENDING`).
2. **Review Queue:** The student retains gate access while in the `PENDING` state. The request appears on the Dean's review queue (`/sysadmin/academic-status`).
3. **Evaluation:** The Dean reviews the incident report, student defense, and departmental recommendations.
4. **Approval & Enforcement:** The Dean approves the sanction. The API validates that the approver is distinct from the initiator. Upon confirmation:
   - Student state transitions to `DEBARRED` or `SUSPENDED`.
   - Gate access is immediately disabled via the access control subsystem.
   - Examination hall tickets and registration eligibility are revoked.

## Security notes
* **Authentication:** Authenticated via rotating JWT tokens stored in HttpOnly cookies and Bearer headers, revalidated by `/api/auth/session`.
* **Two-Person Integrity Rule:** Enforces separation of powers—no single official can unilaterally debar a student without independent two-person authorization (HOD/Chief Warden flag + Dean/Principal approval).
* **RBAC & Authorization:** Server-side route handlers enforce access via `withAuthorization({ requiredRole: ['dean', ...] })`. UI elements are protected with `AuthGuard allowedRoles={['dean', ...]}`.
* **Audit Trail:** Every action on the academic status console writes an immutable audit record containing the approver's user ID, IP address, and rationale.


## Gaps & Research

### Institutional context
The Dean is the academic supervisor at JNTUH CEJ, overseeing the Vice-Principal and all academic operations. Reviews academic standing of all students, ensures institutional compliance with JNTUH/AICTE/NBA standards, and approves cross-department academic decisions.

DEBARRED requires two-person approval (HOD + Dean/Principal) — the Dean is the second approver.

### Missing (not in app yet)
1. **Academic KPI dashboard** — no single view showing academic performance across all departments
2. **DEBARRED case file** — no structured case file for disciplinary escalation
3. **Board of Studies digital minutes** — no digital record of academic council decisions
4. **AICTE inspection readiness** — no compliance checklist for AICTE inspections
5. **NBA accreditation tracking** — no tracking of NBA self-study report progress
6. **Cross-department benchmarking** — no structured comparison of department KPIs
7. **Academic calendar management** — no digital academic calendar with exam schedules
8. **Student academic alerting** — no proactive alert when a student's attendance drops below threshold

### Implementation notes
- Dashboard leads with academic standing, compliance, cross-department view
- Dean agent is the second approver for DEBARRED status
- Academic KPIs: attendance, marks, pass rate, compliance score
- Board of Studies: structured minutes with decisions and action items

### Agent persona
- Focus: academic governance, compliance, cross-department review
- Can: approve DEBARRED (second person), review compliance, compare departments
- Cannot: self-approve academic status; must follow two-person rule for DEBARRED
- Escalation: to Principal for final academic decisions; to JNTUH VC for compliance matters



## Cross-Role Dependencies

### Dean should see (read-only)
- **hod**: department KPIs, academic status, exam proposals → Department health
- **vp**: academic exceptions, exam coordination → What VP is handling
- **principal**: DEBARRED case files, compliance → What Principal decided
- **exam_branch**: result processing, discrepancy reports → Exam accuracy

### Dean should NOT see
- **sysadmin**: infra, MFA, RLS → not Dean's concern
- **admin**: user governance, audit → not Dean's concern

### Dean escalates to
- **principal**: DEBARRED (two-person with HOD), compliance matters
- **JNTUH VC**: AICTE/NBA inspections, academic governance

### Dean borrows from
- **hod**: academic status flags (hod flags, dean approves DEBARRED with principal)
- **exam_branch**: discrepancy reports (exam_branch detects, dean reviews)

---

## Multi-Role, Workspaces & Data Entry (added 2026-12-25)

**Shared platform model — read [`_platform-model.md`](_platform-model.md).**

- **Multi-role users:** this role can coexist with others on one account (`user_roles`
  junction). When a user holds multiple workspaces, the header `ProfileSwitcher`
  lets them switch; `PATCH /api/me/active-context` persists the active one. The
  dashboard for *this* role appears only when this role is the active workspace.
- **Data entry via the agent:** institutional data this role owns is entered through
  the agent page (`/sysadmin/agent-command-center`) — upload/validate/fill-gaps/commit —
  never through free-form admin forms.
- **Accountability:** gaps this role owns are `notifications` rows with
  `event_type='class_config_gap'` and a `block_key` (see the gap register in
  `docs/roles-allocation-blueprint.md`). Each auto-resolves once fixed.
