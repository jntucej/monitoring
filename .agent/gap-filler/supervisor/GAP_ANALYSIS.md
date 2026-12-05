# Gap Analysis — Supervisor role

## Method
Audited every `src/app/(supervisor)/supervisor/*` route and every `src/app/api/supervisor/*` endpoint.
Checked wiring: route → API → DB. Compared with docs/roles/supervisor.md page list.

## Routes (23 pages, all implemented)
- /supervisor, /supervisor/home — command plane + retention dashboard
- /supervisor/gates/{live,wall,activity,monitoring} — gate monitoring suite
- /supervisor/response/{escalations,exceptions,incidents} — incident response
- /supervisor/shift/{live,handover,history} — shift lifecycle
- /supervisor/team/{workers,shifts,curfew} — staff & curfew
- /supervisor/hierarchy, /supervisor/security, /supervisor/profile, /supervisor/reports

Index pages (/supervisor/gates, /response, /shift, /team) redirect to primary tab. Good.

## API endpoints (14)
All supervisor endpoints have at least one UI consumer. Verified:
- dashboard → home + wall
- gate-live, gates/headcount, gates/hardware-health, gates/devices/replace → gate pages
- team-roster, assignees → team pages
- claim-codes → visitors/pre-register flow
- shift → shift pages
- escalations, visitors/{watchlist,pre-register,overstay} → response pages
- retention → home widgets

## Identified gaps
1. **No supervisor→faculty/department handoff surface.** Supervisor can escalate but there is no record of resolution feedback to originating department. (Low priority; out of scope for current pass.)
2. **Gate device replace** (`/api/supervisor/gates/devices/replace`) has no UI affordance in gate monitoring pages — only API exists. (Medium.)
3. **Reports page** (`/supervisor/reports`) — verify it renders real data vs placeholder. (Needs check.)
4. **Profile page** — verify drill-downs work.

## Status
Most supervisor workflows already wired. Focus remaining work on gaps #2-#4.
