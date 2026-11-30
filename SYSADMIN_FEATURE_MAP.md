# SysAdmin Dashboard — Feature Coverage Map

Single **Mission Control** app at `/sysadmin` (13 workbenches, 5 sections).
Legacy `/sysadmin/*` pages are **kept** — their features persist on their own
routes AND are surfaced in the dashboard where they apply. Nothing removed.

## Dashboard workbenches (the new UI)
| Section | Workbench | Managed feature | Powered by endpoint(s) |
|---|---|---|---|
| OVERVIEW | Mission Control | KPIs, health, live catalog | `/api/sysadmin/state` `/api/sysadmin/infrastructure` |
| OBSERVE | Kernel & Infra | Outbox DLQ, LLM circuit, R2 | `/api/sysadmin/outbox/replay` `/api/sysadmin/harness` |
| OBSERVE | Runtime & Backup | Outbox/LLM/R2/Docker, topology scaffold | `/api/sysadmin/topology` `/api/gates` |
| SHAPE | Campus Topology | DAG, 1-click create gate, rebuild | `/api/sysadmin/topology` `/api/sysadmin/topology/execute` |
| SHAPE | Role Hierarchy | 6-hierarchy Role DAG + modules | `/api/roles-graph` `/api/users` |
| GOVERN | Governance & Quorum | dry-run, regulation clone, two-person quorum | `/api/sysadmin/policy-console` `/api/sysadmin/regulation/clone` `/api/sysadmin/quorum/cosign` |
| GOVERN | Policy & Co-Sign | linter, dry-run, co-sign | `/api/sysadmin/policy-console` `/api/sysadmin/policy-console/dry-run-verify` |
| GOVERN | CoC Policies | code-of-conduct registry | `/api/sysadmin/conduct` |
| GOVERN | Approvals | role/promotion request queue | `/api/admin/role-requests` |
| GOVERN | People | roster + add person | `/api/admin/users` (GET list / POST create) |
| AUTOMATE | Automation & Forms | adapters, runtime, Form Schema Builder | `/api/sysadmin/adapters/upsert-or-test` `/api/sysadmin/form-schemas` |
| AUTOMATE | Smart Scheduling | gate hours / shifts / curfew | (SmartSchedulingAssistant) |
| AUTOMATE | Settings & Audit | system settings + bento presets + audit | `/api/system/config` `/api/sysadmin/workspace-presets` `/api/admin/audit` |

## Legacy pages kept on their own route (feature preserved)
`/sysadmin/people`, `/gates`, `/health`, `/mess/*`, `/alerts`, `/audit`,
`/departments`, `/students`, `/classes`, `/attendance`, `/integrations`,
`/jobs`, `/autonomous`, `/autopilot`, `/backup*`, `/compliance`, `/security`,
`/feature-flags`, `/runbooks`, `/safety`, `/promotions`, … (85 routes).
Each keeps its own shell + data; the layout only strips the shell for the 13
consolidated workbench routes.

## Endpoints added/ensured this pass
- `GET /api/sysadmin/conduct` — CoC registry (backed by `COC_POLICIES`).
- `GET /api/admin/users` + `POST /api/admin/users` — people roster (verified
  existing, role-gated admin/sysadmin, rate-limited).

## How to add a feature to the dashboard
1. Confirm its endpoint exists under `src/app/api/sysadmin|admin` (or add it).
2. Add a workbench: nav item (MissionControl) + view (SysadminMissionPage) +
   render block + alias page `src/app/(sysadmin)/sysadmin/<route>/page.tsx`.
3. Build: `next build` (exit 0) + `tsc --noEmit` (clean).
