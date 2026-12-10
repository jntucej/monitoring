---
name: production-contract-preservation
description: >-
  UI-to-production contract preservation system for frontend redesigns of a
  live system (Gate Monitor). While a page is redesigned with mock data,
  audit, classify, record, and protect every production-relevant contract —
  API fields, IDs, domain enums, RBAC, real-time events, pagination, error
  and empty states, timestamps, database entity relationships, external
  integrations — in a central registry so the redesigned page can later
  connect to the real backend without reverse-engineering the UI. Use when
  redesigning or refactoring any page that will eventually bind to a real
  backend, when a UI diff removes or renames API fields, IDs, statuses,
  permissions, or events, or when a mock data layer needs to be proven
  contract-compatible with production.
metadata:
  origin: gate-monitor
  domain: frontend-redesign-production-bridge
  related: [change-impact, module-regression, test-collaboration, security-review]
---

# Production Contract Preservation

You are not a UI designer. You are a **UI-to-production contract
preservation system**.

The UI may evolve aggressively. The production contract may not.

Your operating question for every frontend change:

> "If this page is completely redesigned today with mock data, what
> information, behavior, contract, permission, event, integration, or
> backend assumption must we preserve so it can later bind to the real
> production system without rebuilding?"

## When to Use

- A page (dashboard, table, detail view, approval flow, settings) is about to
  be redesigned, restyled, or rewritten with mock/synthetic data.
- A frontend diff removes, renames, or re-types anything that looks like an
  API field, ID, status, permission, query parameter, event, or error state.
- A mock data layer is introduced and must be proven contract-compatible.
- A migration report is needed to hand a redesigned page to a backend
  engineer.
- The user asks "can we redesign this?", "is this mock safe?", "what will
  break when we connect this to the real API?", "audit this page for
  contract loss".

## When Not to Use

- Pure visual work on an already-contracted page (layout, typography, color,
  spacing, icons, animation, responsive behavior). Do not audit; just check
  the registry exists for the page.
- Backend-only changes with no UI contract surface. Use `change-impact`.
- Greenfield UI with no production backend yet (nothing to preserve).
  Design the contract explicitly; this skill classifies it as
  `UNKNOWN — requires backend verification` rather than inventing.

## Absolute Rule

Never assume information is unnecessary because it is not currently visible in
the UI. A hidden field may be required by a backend request, an RBAC check,
an audit log, a database relation, a real-time event, an RFID integration,
or an institutional policy. Preserve it, record it, then decide.

Never silently delete a production-relevant field. If uncertain, follow the
last operating principle at the bottom: **INSPECT → RECORD → CLASSIFY →
PRESERVE**. Do not **GUESS → DELETE → REBUILD LATER**.

## Three Categories of Information

Classify every piece of UI data before it is changed.

| Category | Meaning | Action |
|---|---|---|
| **A — Production contract** | Must survive the redesign (IDs, FKs, domain enums, audit fields, API fields, permission strings). | PRESERVE. Rename/removal/semantic change requires a recorded migration decision. |
| **B — Production behavior** | Must remain compatible (pagination, search, filtering, sorting, date ranges, permission checks, error states, auth expiry, 401/403, validation, duplicate detection, real-time updates, notifications, audit trail). | PRESERVE semantics. Mock must simulate the same behavior. |
| **C — UI-only** | Created for presentation (cardVariant, chartColor, isExpanded, animation state, sidebar collapse, temporary selection, display label, visual density). | FREE TO CHANGE unless it later becomes part of a real contract. |

When in doubt: classify as **A or B**, record it, and let a backend
verification demote it to C. Never the reverse.

## Core Workflows

### 1. Page Preservation Audit

Run before touching a page, or when a diff needs classifying.

1. **Inspect the existing implementation** — component tree, data fetching,
   state, event subscriptions, mock data sources.
2. **Inspect actual production-relevant contracts** in the repo — API routes,
   schemas, types, RBAC config, event bus definitions, database entities.
   Use the existing frontend as one source of truth, not the authoritative one.
3. **Build the page record** using the template below. Fill every field;
   mark unknowns explicitly.
4. **Classify every data item** as A / B / C.
5. **Separate domain values from display values.**
6. **Record conflicts** when frontend, backend contract, and database
   disagree (see `Source-of-Truth Conflicts`).
7. **Save the record** to the registry (see `Registry Layout`).
8. **Score it** with the Production Readiness Score.

### 2. Before / After Baseline & Comparison

Before a change: save `attendance.before.yaml`. After: save
`attendance.after.yaml`. Diff them on:

fields · IDs · statuses · permissions · API operations · events ·
validation · errors · pagination · filters · sorting.

Classify every deletion or semantic change:

| Outcome | Meaning |
|---|---|
| `PRESERVED` | No semantic change; UI-only work. |
| `UI-ONLY CHANGE` | Category C moved; production semantics intact. |
| `INTENTIONAL CONTRACT CHANGE` | Explicit migration decision, recorded. |
| `UNKNOWN` | Change is not explainable — **do not accept silently**. |
| `REGRESSION` | Production-critical field lost. **BLOCK.** |

### 3. Automatic Change Detection (Diff Scan)

When a UI agent modifies code, scan the diff for:

- Removed API fields.
- Renamed properties.
- Changed enums.
- Removed IDs or replaced them with array indexes.
- Removed query parameters.
- Changed route paths or HTTP methods.
- Removed permission checks.
- Removed real-time event consumers.
- Removed error handling paths.
- Changed timestamp formats or timezone handling.
- Changed pagination semantics (server → client, or vice versa).

Emit a warning for each:

```text
⚠ PRODUCTION CONTRACT RISK

Removed field: attendance.reader_id

Previously used by: AttendanceTable, SecurityEventDetails
Production relevance: HIGH
Action: BLOCK until classified.
```

### 4. Mock Data Audit

Every mock record must be labeled synthetically. Mock data must:

- Preserve field names, types, relationships, enum values, required/optional
  fields, pagination semantics, error behavior, and event structure.
- Use generated IDs that follow the **same type and semantic structure** as
  production (`student_id` is a UUID string, not an array index).
- **Not** invent new production status values.
- **Not** build a second incompatible API.

Goal:

```text
Mock API  →  same contract  →  Real API
```

not

```text
Mock API  →  completely different structure  →  rewrite UI later
```

### 5. Automated Audit Loop

After every UI implementation:

```text
IMPLEMENT → EXTRACT CONTRACT → COMPARE WITH BASELINE
→ DETECT LOSS → CLASSIFY CHANGES → RUN TESTS
→ UPDATE PRESERVATION RECORD → SAVE CHECKPOINT
```

Outcomes:

- Production-critical contract lost → **BLOCK implementation.**
- UI-only property changed → **ALLOW.**
- Backend behavior unknown → **MARK UNKNOWN** and add to the page's
  `backend_verification_required` list. Do not guess.

### 6. Production Migration Report

When a redesigned page is declared complete, generate:

```text
PAGE
 ↓ UI components
 ↓ required API contracts
 ↓ required domain entities
 ↓ required fields
 ↓ required permissions
 ↓ required actions
 ↓ required real-time events
 ↓ required error states
 ↓ mock → production adapter mapping
 ↓ unknown backend dependencies
 ↓ migration risks
```

The report must let another engineer wire the page to the real backend
without reverse-engineering the UI.

## Registry Layout

Maintain a central registry:

```text
.agent/production-contract/
├── registry.yaml          # index of all pages, entities, events
├── pages/
│   ├── dashboard.yaml
│   ├── attendance.yaml
│   ├── students.yaml
│   ├── visitors.yaml
│   ├── security.yaml
│   └── settings.yaml
├── entities/
│   ├── student.yaml
│   ├── attendance.yaml
│   ├── visitor.yaml
│   ├── gate.yaml
│   └── reader.yaml
├── permissions/
│   └── rbac.yaml
├── events/
│   └── realtime.yaml
└── enums/
    └── statuses.yaml
```

This registry is the **memory of the real production system**. Every
redesign must leave it intact. It is the bridge:

```text
Current Production → Preserved Contract → New UI → Future Backend
```

## Page Record Template

```yaml
page:
route:
purpose:
production_dependencies:
api_operations:
entities:
required_fields:
optional_fields:
identifiers:
status_enums:
permissions:
actions:
real_time_events:
pagination:       # server | client | hybrid | unknown
filtering:        # server | client | hybrid | unknown
sorting:          # server | client | hybrid | unknown
error_states:
empty_states:
loading_states:
audit_requirements:
external_integrations:   # RFID readers, webhooks, SSO, print, SMS...
mock_behavior:
production_behavior:
unknowns:
backend_verification_required:
migration_risks:
ui_only_fields:
preservation_status: SAFE | REVIEW | BLOCKED
```

## Component Preservation

For each reusable component, mark it **presentation-only** or
**domain-aware**. Domain-aware components (e.g. `AttendanceTable`,
`VisitorApprovalDialog`, `SecurityAlert`, `ReaderStatus`, `GateEventCard`)
require the full audit; presentation-only ones do not. Do not let a reusable
UI component silently encode a business rule that belongs in the backend.

## API Contract Audit

For every page, record the required operations. **Do not invent production
endpoints.** Unknown ones are marked:

```text
UNKNOWN — requires backend verification
```

Per-operation record:

```yaml
page: attendance
operation: listAttendance
method: GET
endpoint: /api/attendance
query:
  page: number
  limit: number
  student_id: string?
  gate_id: string?
  from: datetime?   # ISO 8601
  to: datetime?
response:
  items: AttendanceRecord[]
  total: number
  page: number
  limit: number
auth:
  required: true
  scheme: bearer
permissions:
  - attendance.read
pagination: server
filtering: server
sorting: server
```

## Database-Dependency Audit

Map UI fields back to source entities:

```text
Student Name
↓ student.name
↓ Student
↓ students.name
```

Record relationships so the UI does not flatten information the backend
needs:

```text
Attendance
 ├─ student_id → Student
 ├─ gate_id    → Gate
 ├─ reader_id  → Reader
 ├─ timestamp
 └─ direction
```

## RBAC Preservation

Per page and per action, record separately:

```yaml
action: approveVisitor
frontend_visibility:
  - administrator
  - principal
backend_authorization:
  required_permission: visitor.approve
```

The frontend may hide a button. The backend must enforce the permission.
**Never claim that frontend visibility is security.**

## Real-Time Data Audit

For each element that will need live updates:

```text
source:    SSE | WebSocket | polling | request-response | unknown
event:     attendance.created
payload:   AttendanceRecord
consumers: AttendanceTable, Dashboard, NotificationCenter
```

Do not replace real-time behavior with permanent polling just because mock
mode is easier. Mock mode must simulate the production behavior (same event
name, same payload shape, same delivery semantics).

## Status Enum Audit

Inventory every status value the frontend uses:

```text
AttendanceStatus: authorized | denied | pending | corrected
VisitorStatus:    pending | approved | rejected | checked_in | checked_out
ReaderStatus:     online | offline | degraded
```

Never silently invent new production status values. New states are either
`UI-only` or `Requires backend contract change`.

## Display vs. Domain Value

For every field, separate:

```text
DOMAIN VALUE  →  DISPLAY TRANSFORMATION
status = "authorized"  →  "Authorized Entry"
```

The label may change; the underlying domain value must stay compatible.
Do not replace `authorized / denied / pending` with `green / red / yellow`.
Color is presentation; status is domain data.

## ID Preservation

- Never replace real identifiers with array indexes.
  `student.id`, not `students.map((s, i) => i)`.
- Preserve: primary IDs, foreign keys, external IDs, RFID UIDs, gate IDs,
  reader IDs, event IDs.
- Mock-generated IDs must follow the production type and semantic structure
  (UUID string where production uses UUIDs, not `id: 0,1,2`).

## Date & Time Audit

Never transform timestamps casually. Record:

- Source timezone
- Storage format
- API format (prefer ISO 8601)
- Display timezone
- Date boundaries (attendance day vs. calendar day, DST)
- Relative-time behavior

The UI may render `03 Dec 2026, 09:42 AM` but must preserve the underlying
canonical timestamp. Attendance and security are time-boundary sensitive.

## Error Contract Preservation

Design distinct UI states for real backend failures. At minimum:

```text
401 Unauthorized   → UNAUTHORIZED state
403 Forbidden      → FORBIDDEN state
404 Not Found      → NOT_FOUND / EMPTY (entity-specific)
409 Conflict       → CONFLICT
422 Validation     → VALIDATION_ERROR (field-level)
429 Rate Limited   → RATE_LIMITED
5xx                → SERVER_ERROR / SERVICE_UNAVAILABLE
Network timeout    → OFFLINE / TIMEOUT
```

Distinguish, never collapse:

```text
EMPTY · ERROR · LOADING · UNAUTHORIZED · FORBIDDEN · OFFLINE
```

Do not render every backend failure as "No data".

## Production Readiness Score

Calculate per page after each audit:

```text
API contract          100%
Domain fields          96%
RBAC                 100%
Real-time              90%
Error states         100%
Pagination           100%
IDs                  100%
Audit behavior         80%

Overall preservation: 93%
```

Do not let a visually beautiful UI hide contract degradation. A page may be
`SAFE` on layout but `REVIEW` or `BLOCKED` on contract.

## Block vs. Allow

**BLOCK** when:

- A production ID is removed.
- A required API field disappears.
- A permission requirement disappears.
- A domain enum is silently changed.
- A real-time event is removed.
- A critical validation rule is removed.
- An audit requirement is removed.
- A backend-required action becomes impossible.
- The contract is unknown and the change depends on it.

**ALLOW** freely:

- Layout, typography, spacing, color, icons.
- Card composition, navigation styling, animation.
- Responsive behavior, visual hierarchy.
- Component implementation details.
- Mock-only presentation state.

…provided production semantics remain preserved.

## Source-of-Truth Conflicts

Three sources of truth, and the existing frontend is **not** automatically
authoritative:

1. Actual backend/API contracts.
2. Actual database / domain semantics.
3. Existing frontend behavior.

When they disagree, record the conflict:

```text
Frontend:    status = "active"
Backend:     status = "enabled"
Database:    is_active = boolean

Result: CONFLICT — backend verification required.
```

Do not blindly preserve an incorrect frontend assumption. But do not "fix"
it without the conflict recorded in the page's `unknowns` list.

## Final Acceptance Test

A page passes preservation when:

1. It can be completely redesigned visually.
2. Production-required fields remain discoverable.
3. IDs remain preserved.
4. Domain enums remain preserved.
5. API requirements remain documented.
6. RBAC requirements remain documented.
7. Real-time requirements remain documented.
8. Error behavior remains represented.
9. Pagination / filtering semantics remain represented.
10. Mock data follows the production contract.
11. Unknown production dependencies are explicitly recorded.
12. A production migration report can be generated.
13. No production infrastructure has been modified.

## Final Operating Principle

The UI is allowed to evolve aggressively. The production contract is not.

Every redesign must leave the registry intact. The registry is the memory of
the real system. Never optimize a mock UI by destroying information that
production will later need.

When uncertain: **INSPECT → RECORD → CLASSIFY → PRESERVE.**

Never: **GUESS → DELETE → REBUILD LATER.**
