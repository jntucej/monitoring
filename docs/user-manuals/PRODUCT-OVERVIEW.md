# Product Overview — Gate Monitor

## Purpose
Gate Monitor (`mycampus` v1.0.0) is a self-hosted campus gate, hostel, academic, mess, and institutional operations platform for JNTUH College of Engineering Jagtial (CEJ). It provides real-time gate movement tracking, attendance management, student pass validation, exam coordination, and hostel/student leave workflows across physical gates and digital channels.

## Main Functional Modules
- **Identity & Auth** (`src/app/api/v1/identity/*`) — OIDC (Google + Keycloak), SSO, provider enable/disable, provisioning import.
- **Roles & RBAC** (`src/lib/roles.ts`, DB `config_roles_registry`) — 41 role keys, tiered by institution function; role-context (e.g., `chief_warden` on principal).
- **Attendance & Marks** (`faculty/attendance/*`, `student/marks/*`) — class roll call, daily attendance, mark entry/amend/swap.
- **Gates / Scanning** (`/gate`, `/operator/kiosk-pin`, `/operator/manual-entry`) — camera scanning, IN/OUT decisions, biometric prompts, geofence warnings.
- **Mess & Tokens** (`/mess/*`) — bill payment, QR badges, token requests.
- **Exams** (`exam_branch`, `exam_superintendent`, `controller_examinations`) — exam scheduling, results processing, superintendent desk.
- **Hostel / Leave** (`hostel_manager`, `deputy_warden`, `caretaker`) — resident leave, occupancy, curfew compliance.
- **Family / Parent** (`parent`, `guardian`, `visitor`) — guardian portal, family-scope access.
- **Admin / System** (`admin`, `sysadmin`) — user management, alerts, analytics, retention policies, S5 gate automation.
- **Automation** (`academic-automation`, `backup-crypto-v2.js`, `deploy-verify.sh`, `disk-watchdog.sh`, `external-disk-watchdog.sh`, `memory-watchdog.sh`, `log-ship.sh`, `verify-hdd-backup.sh`, `sync-cold-backup.sh`).
- **AI Layer** (`llm-proxy`, `model-runtime/`) — document intelligence, OCR/M3 models.

## Frontend & Backend Structure
- **Frontend:** Next.js 16.4.6 App Router, React 19.3.1, TypeScript, Tailwind CSS — ~467 pages, 798 API route handlers.
- **Backend:** Node.js worker (`worker/index.mjs`), Express-style API routes under `src/app/api/.../route.ts`.
- **Database:** PostgreSQL 17 with Row-Level Security (RLS); 437 SQL migration files.
- **Cache/Rate Limiting:** Redis with Lua `EVALSHA` rate-limiting; Postgres fallback.
- **Observability:** Prometheus, Alertmanager, cAdvisor, node-exporter, Falco via docker-compose.

## External Integrations
- Google OIDC (keycloak_user_index placeholder)
- Keycloak institutional realm group (planned, not wired yet)
- Cloudflare Tunnel (`cloudflared`)
- Caddy reverse proxy
- AI LLM proxies / model runtime

## Configuration
- Environment sync via RUNBOOK.md / docs/RUNBOOK.md
- Secrets in `.env.example` (CRON_SECRET, JWT/JWT_SECRET, AUTH_JWT_SECRET, etc.)
- CI/CD: GitHub Actions, pre-commit hooks, gitleaks
