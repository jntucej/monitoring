# Student Role Inventory

## Student routes (55 page files under `src/app/(student)/student/`)
Grouped by module:

| Module | Routes |
|--------|--------|
| **Entry / dashboard** | `page.tsx` (→ `/student/dashboard`), `dashboard/`, `legacy-home.tsx` (legacy), `hub/`, `class-dashboard/` |
| **Academics** | `academics/`, `marks/`, `exams/`, `assignments/`, `calendar/`, `knowledge/`, `achievements/` |
| **Attendance** | `attendance/`, `attendance-calendar/` |
| **Hostel & mess** | `hostel-mess/`, `mess/`, `mess/token/`, `mess/token/[eventId]/`, `mess/qr/`, `mess/special/`, `mess/reviews/`, `mess-bill/` |
| **Passes & requests** | `passes/`, `passes/[ticket]/`, `gate-pass/` (→ `passes`), `pass-application/` (→ `requests`), `leave-requests/` (→ `permissions/new`), `class-requests/`, `request-tracking/`, `permissions/`, `permissions/new/` |
| **Campus & services** | `campus/`, `my-events/`, `services/`, `bridge/` |
| **Complaints & safety** | `complaints/`, `complaints/[id]/`, `complaints/new/`, `sos/`, `anti-ragging/` |
| **Profile & security** | `profile/`, `profile/privacy/`, `profile-security/`, `profile-security/sessions/`, **`profile-security/pass-qr/` (NEW this pass)** |
| **Misc** | `activity/`, `history/`, `id/`, `coordinator/` |

## Student APIs (27 routes under `src/app/api/student/`)
`academic-plan`, `assignments`, `attendance`, `attendance-calendar`, `attendance/condonation`, `attendance/dispute`, `attendance/overview`, `attendance/threshold`, `capabilities`, `curfew-acknowledge`, `dashboard`, `emergency-alert`, `facility-feedback`, `fees`, `guardian`, `guardian-link`, `insights`, `library`, `marks`, `me/class`, `meal-opt-out`, `meal-opt-out/[id]`, `mess-bill`, `next-exam`, `parent-visits`, `registration`, `scholarships`, `state`

Plus BFF aggregators: `/api/hub/student` (single-call student hub), `/api/config/catalog` (institutional policy metadata: thresholds, form schemas, pass types, etc.).

## Key components (`src/components/student/`)
- `StudentDashboardShell` (legacy, now unused), `StudentLivingHub`, `StudentAttendancePage`, `StudentMarksPage`, `StudentExamsPage`, `StudentFeesPage`, `StudentHostelMess`, `StudentLibraryPage`, `StudentScholarshipsPage`, `StudentServices`
- Home widgets (`src/components/student/home/`): `ContextCard`, `MyStatsCard`, `TodayStatus`, `MyDayStrip`, `ActionItemsStrip`, `ActivePassCard`, `CampusPulseStrip`, `QuickLinksRow`, `GuardianCallButton`
- Pass/QR: `ActivePassQrCard`, `PassQrModal`, `QuickPassComposer`
- Auth/state hooks: `useStudentState` (wraps `/api/student/state`), `useCatalog` (wraps `/api/config/catalog`), `useApiResource` (generic)

## Role config
- `src/config/roles/student.ts` — STUDENT_CONFIG (teal/playful identity, vocabulary, predicates over WorkspaceContext).
- Nav manifest: `src/app/(student)/student/_shell/nav.ts` — `STUDENT_NAV` + `STUDENT_MOBILE_TABS`.
- Persona: `src/hooks/usePersona.ts` — hosteller/day_scholar resolution (auth-store field → entry type → hostel evidence → default day_scholar).
- AuthGuard allowed roles for the student area: `["student","admin","sysadmin"]`.

## Mock-mode gap
`src/lib/mock/data.ts` + `src/lib/mock/fetchShim.ts` provide dev-only in-memory responses for a **small** set of endpoints. Student-specific `/api/student/*` and `/api/hub/student` are **not** in `MOCK_DATA` — they 401/404 in pure mock mode.
