# Backend Integration Audit — UPEE

## Data sources
- Postgres (migrations in repo root `_*.sql`), RLS policies, `app_role`.
- Supabase client present (`@supabase/supabase-js`) — verify usage.
- BFF endpoints under `src/app/api/...` (e.g. `/api/hub/student`, `/api/student/dashboard`, `/api/config/catalog`).
- External: S3, Redis, nodemailer, maplibre, recharts.

## Existing endpoints (representative)
- `/api/hub/student` — student dashboard hub (persona, profile, attendance, passes, assignments, lockdowns)
- `/api/student/dashboard` — gate/curfew/outing snapshot
- `/api/student/attendance/overview` — next classes today
- `/api/config/catalog` — thresholds, facilities config
- `/api/admin/*`, `/api/operator/*`, `/api/gate/*`, `/api/sysadmin/*`

## Findings
- Real-data discipline is strong on student/admin dashboards (explicit empty states when null).
- Mock/fabricated data present in: `SentinelSysAdminDashboard` (hardcoded incidents, hosts, logs, compliance checks). This is a demo UI, not a real product surface.
- `CampusAnalyticsBento` defaults to empty arrays (good) but callers can pass fabricated data; no real API binding exists (component is dead anyway).

## Policy
- Never fabricate production data.
- Never create duplicate endpoints without checking existing ones.
- Never bypass authorization / never expose sensitive fields.
- Never destructive DB migrations automatically.
- Never deploy/modify production infra without authorization.

## Action
- Quarantine or clearly label mock-only components (Sentinel dashboard) as demo; do not present as real product data.
- Do not mount mock bento components without a real data source.
