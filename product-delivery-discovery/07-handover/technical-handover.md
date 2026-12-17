# Technical Handover — "for the next maintainer who has not seen this system"

**Status:** VERIFIED. `HANDOVER.md` is purpose-built for this.

## Contents (10-point orientation)
`HANDOVER.md` gives:
1. What the system does (gate access, infra, application, autonomous self-heal).
2. Day-one login (`docker compose ps`, Caddy/static `/status`, direct `psql` for triage, `scripts/create-first-sysadmin.sh`).
3. RTO/RPO targets — **RTO 4h, RPO 1h**; backups every 6h via `/etc/cron.d/gate-backup`, nightly verify 03:15, quarterly restore drill, monthly chaos test.
4. Escalation ladder (4 levels, `escalation_contacts`, editable at `/sysadmin/actions`).
5. The four dashboards: `/status` (Caddy static, survives web-down), `/admin/health`, `/sysadmin/actions` (approval gate + kill switches), `/sysadmin/health` (full infra).
6. Kill switches table (`automation_controls`): `auto_heal_enabled`, `auto_scale_enabled`, `auto_response_enabled`, `backup_verify_enabled`, `drill_enabled`.
   - source: `HANDOVER.md` §1-6; confidence HIGH, VERIFIED.

## Container topology handed over
- `gate_postgres` (supabase/postgres:17.6), `gate_redis`, `gate_web` (Next.js 16), `gate_worker` (job scheduler + autonomous SRE loop), `gate_caddy` (proxy + static /status), `gate_llm_proxy`, `gate_prometheus`, `gate_alertmanager`, `gate_cadvisor`, `gate_node_exporter`, `gate_falco`, `gate_cloudflared` (+ `/opt/server-monitoring` Grafana/Loki/Alloy).
  - source: `HANDOVER.md` §1; confidence HIGH.

## Ownership matrix (operational, not a formal doc)
- Owner roles for escalation: sysadmin → principal → admin (`escalation_contacts` levels 1-4).
  - source: `HANDOVER.md` §4; confidence HIGH.

## Related handover docs
- `RUNBOOK-DR.md` — incident response & DR companion.
- `docs/HANDOVER`-adjacent: `docs/pre-deployment-readiness-audit.md` (last deploy record + rollback).
- `docs/identity/server-setup/14-rollback-and-recovery.md` — identity-specific rollback.
  - source: folder listings; confidence HIGH.

**Conclusion:** Technical handover is **VERIFIED** and strong. Formal ownership-matrix / support-contacts *artifacts* beyond `escalation_contacts` are UNKNOWN (no named SLA/support-contacts register found).
