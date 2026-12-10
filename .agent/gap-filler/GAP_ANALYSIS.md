# Gap Analysis — Endpoint→UI Audit (2026-12-10)

## Method
- Enumerated all `src/app/api/**/route.ts` (≈560 endpoints across ~40 groups).
- For each `/api/<group>`, counted non-API files referencing `/api/<group>`.
- 0-caller groups = potential orphans (some are legitimately server-to-server/webhook).

## Orphan / under-wired endpoint families (0–1 UI callers)
| Group | Endpoints | UI callers | Verdict |
|---|---|---|---|
| `/api/confirmations` | me, [id]/decide | 0 | Orphan — no UI. Consent/confirmation queue. |
| `/api/delegations` | graph | 0 | Orphan — delegation graph. |
| `/api/regulations` | publish, publish/dry-run | 0 | Orphan — regulation publish flow. |
| `/api/attachments` | storage-status | 0 | Orphan — storage status (ops). |
| `/api/achievements` | me, award, templates, share, [id]/share | 0 | Duplicate of `/api/campus/achievements` (the UI calls the campus one). |
| `/api/activity` | me, summary, archive, authority-add, [id]/read | 0 | UI calls `/api/persons/:id/history` instead. |
| `/api/campus-feed` | me, ingest-pdf, … | 0 | UI calls `/api/campus/feed` instead. |
| `/api/features`, `/api/docs`, `/api/harness`, `/api/ai`, `/api/deployment`, `/api/my`, `/api/voice`, `/api/ws`, `/api/mobile`, `/api/class-level-issues` | various | 0 | Mostly server-to-server / webhooks / mobile app / dev harness — not web-UI by design. |

## Navigation gaps (high-impact)
- `/chat` renders `StudentGroupChatHub` with NO in-page nav/breadcrumb (students lose orientation).
- Faculty & HOD shells have no `/chat` entry — they must answer Knowledge Gap Cards
  (resolve → `/api/faculty/bridge/reply`) but have no obvious UI route into the group.

## Decision (this pass)
1. Add role-aware DrillDownNav to the /chat hub (student: back to bridge/dashboard;
   faculty/hod: "open the group to answer a gap card").
2. Add `/chat` to hod + faculty + principal shells (the gap-card answerers).
3. Leave orphan endpoint families as documented technical debt (deleting routes is
   gated; they may be consumed by the mobile app / future surfaces). No new UI pages
   (consolidation principle: avoid page sprawl).

## Filled in follow-up (user: "focus gate monitoring + attendance")
- `/chat` hub scoped to STUDENTS only (commit 7f1095f4). Authority roles keep the
  generic UI; students get the 3-stream hub + a DrillDownNav (bridge/complaints/
  notices/dashboard) so /chat is not a dead-end.
- Student dashboard: new "Today at a Glance" gate↔attendance correlation infographic
  + a Fees KPI + recharts "Fee dues" breakdown (commit 1f213864).
- Gate Scan History: new recharts IN/OUT-by-day "Gate movement" trend (same commit).
- All advanced infographics use `recharts` (already a dep) + existing BFF endpoints;
  zero new API routes, zero mock. tsc clean; 3 routes compile 200.

## CSV export — self-scoped (commit 50fd1528)
- **Student movements/attendance export now works** — the `/api/persons/[id]/history`
  + `/history/csv` routes had an off-by-one path-parse bug (dynamic segment parsed as
  the trailing verb → self-scope check compared roll to "history" → always 403 for
  non-privileged roles). Fixed to index-2; also switched the self-scope lookup from
  the Supabase service client to the Postgres query helper so it works in
  pure-Postgres dev. Verified: own-roll export succeeds, other-roll stays 403.
- **New faculty self-scoped export** `GET /api/faculty/attendance/export` — a faculty
  member downloads a CSV of their own classes + their recent attendance markings.
  Server-gated to the caller's classes (class_teacher_id / faculty_assignments);
  supports `days` + `class_id`. UI button added to the faculty attendance page.
- Note: 10+ other `.../[id]/<verb>` routes use `segments[length-2]` correctly
  (the [id] is genuinely the 2nd-from-last) — only the persons history pair was
  miscalculated.
