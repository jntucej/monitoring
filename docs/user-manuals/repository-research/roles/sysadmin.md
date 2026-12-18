# System Administrator — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Server & system manager — owns Docker containers, DB health, RLS drift resolution, DR drills, autonomous SRE bots.
- **Responsibilities:** Keep stack healthy, resolve config drift, manage retention/archival, toggle LLM circuit, manage RBAC, run autonomous SRE loop.
- **Institutional Position:** Institutional admin (server). Exclusive visibility of internal UUIDs.
- **Scope of Authority:** Server-wide + institution-wide.

## 2. Access and Permissions
- **Authorized modules:** sysadmin_console, admin_console, person_profile.
- **UI routes:** 40+ pages under `src/app/(sysadmin)/sysadmin/*` — gates, cron, retention-policies, docker-services, backup, control-studio, agent-command-center, autonomous, alerts/rules, app-map, database-health, redis-worker, monitoring.
- **Capabilities (security):** users.manage, rbac.manage, audit.view, policy.publish, outbox.view, llm.circuit, emergency.command, retention.manage, drift.resolve.
- **Capabilities (ux):** fleet.view, cron.view, drift.view.
- **Denied:** none at system level; destructive routes need step-up auth.

## 3. Navigation
- `/sysadmin/*` (40+ sub-routes)

## 4. Dashboard
- Sentinel dashboard (mock data). KPIs: fleet status, cron jobs, drift state.

## 5. Page-by-Page Instructions
### /sysadmin/gates
- Purpose: gate config, device health, scheduling.
### /sysadmin/cron
- Purpose: job scheduling, run status.
### /sysadmin/retention-policies
- Purpose: data retention/archival.
### /sysadmin/backup
- Purpose: backup operations, verification (`verify-hdd-backup.sh`).
### /sysadmin/control-studio
- Purpose: autonomous agent control.
### /sysadmin/agent-command-center
- Purpose: AI agent orchestration.

## 6. Operational Procedures
1. Login as sysadmin.
2. Monitor drift via `/sysadmin/drift` → resolve config drift (RBAC.md drift.resolve).
3. Toggle LLM circuit breaker via control-studio.
4. Run backup verification: `verify-hdd-backup.sh`.
5. Emergency command: `/api/admin/lockdown` (global or scoped).

## 7. Notifications and Statuses
- Drift alerts, cron job failures, backup status, LLM circuit state.

## 8. Errors and Troubleshooting
- Step-up auth required for destructive routes (muster/start, muster/[id]/close, admin/actions).

## 9. Role Restrictions
- None at system level.

## 10. Related Roles
- admin, principal (quorum partner).

## 11. Verification Requirements
- Drift resolution, LLM circuit toggle, backup verification.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/sysadmin.yaml`, `docs/roles/sysadmin.md`, `src/lib/roles.ts` (SYSADMIN='sysadmin').
