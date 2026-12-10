# Product Context — Gate Monitor (mycampus)

## Product
- **Name:** Gate Monitor (`mycampus` v1.0.0)
- **Tagline:** Campus gate, hostel, academic, mess, and institutional operations platform
- **Institution:** JNTUH College of Engineering Jagtial (CEJ)
- **Status:** IMPLEMENTED (Production Self-Hosted Stack)
- **Last Verified:** 2026-11-26

## Platform
- **Web** (Next.js 16.4.6 App Router, React 19.3.1, TypeScript, Tailwind CSS). 467 pages, 798 API route handlers.
- Self-hosted PostgreSQL 17 (RLS, 321 migrations), Redis (ioredis), Caddy + Cloudflare Tunnel, Node worker (29 jobs), AI layer (llm-proxy, model-runtime), Prometheus/Alertmanager/Falco observability.

## Users & Roles
- **Student** — attendance, academics (marks/exams/assignments/timetable), mess, outpass/leave, SOS, notifications, fees, recap.
- **Faculty** — attendance marking, marks entry, timetable, class sessions, leaves, academic advisories.
- **Class Advisor / HOD** — department command, quorum approvals, governance, escalation.
- **Principal / Vice-Principal** — institutional pulse, policy management, quorum, emergency lockdown, audits.
- **Admin / Sysadmin** — user management, RBAC, catalog, infrastructure, integrations, mission control.
- **Operator / Guard** — gate entry, manual entry, lookup, mode switching, profile.
- **Caretaker / Warden / Mess Staff** — hostel, mess operations, stock, audits.
- **Guardian / Family** — dependent pass/leave submission, contact info.
- **Supervisor / Dean / Exam Superintendent** — oversight, exams, compliance.

## Core Workflows
1. **Gate Monitoring** — scan-based in/out tracking, live presence, anomaly detection, movement logs.
2. **Attendance** — faculty marking, prefill from last marks, lock/condonation, audit trail.
3. **Academics** — marks, exams, assignments, timetable, calendar, session records, dispute filing.
4. **Hostel & Mess** — occupancy, curfew, mess menu/stock, consumption tracking, handover.
5. **Institutional Governance** — policy versioning, quorum co-sign, rollover, escalation, audit.
6. **Emergency** — scoped/global lockdown, blocked-scan monitor, telemetry audit.
7. **Admin Operations** — user/role management, RBAC, catalog, integrations, device settings, backup.

## Key Features (shipped)
- Role-based dashboards (student, faculty, hod, principal, admin, sysadmin, operator, caretaker, guardian, supervisor, dean, mess, worker).
- Live analytics (traffic, webhooks, sustainability, occupancy) — wired to real DB.
- Real-time SSE live feed (campus traffic, kiosks).
- Quorum-based approvals (two-person sign-off).
- Policy linter + dry-run + rollback pointer.
- Audit trail (immutable, Noted records).
- AI-assisted document intelligence (OCR, M3).

## Tech Stack (summary)
- Frontend/API: Next.js 16, React 19, TypeScript, Tailwind CSS (graphite token system).
- DB: PostgreSQL 17 + RLS (321 migrations).
- Cache: Redis (ioredis) + Lua rate-limiting.
- Worker: Node.js (29 jobs).
- AI: llm-proxy + model-runtime.
- Observability: Prometheus, Alertmanager, Falco.

## Design Direction
- **Mode:** Operate (task completion, scanability, native expectations).
- **Visual system:** Graphite tokens (`--bg-base`, `--bg-surface`, `--bg-elevated`, `--text-primary`, `--text-muted`, `--action-primary`, `--action-success`, `--action-danger`, `--action-warning`, `--border`, `--focus-ring`).
- **Motion:** Restored (duration/easing tokens, reduced-motion respected).
- **Components:** Shared primitives in `src/components/ui/` (Button, Modal, Input, Select, Table, Badge).
- **Aesthetic:** Restrained, dense, information-rich; brand in precise details.

## Constraints
- Self-hosted (no cloud SaaS dependency).
- RLS-enforced data isolation per role.
- 80%+ test coverage target (gate tests 307/307 pass).
- No fabricated/mock data in production paths (mock-to-real migration complete).

## Goals
- Production-grade campus operations platform.
- Zero mock data in production (achieved for server-side; client dashboards hydrate from real APIs).
- Accessible (focus rings, keyboard nav, reduced motion).
- Performant (motion tokens scoped to interactive elements, no blanket transitions).
