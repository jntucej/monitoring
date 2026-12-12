# Executive Summary

## What Gate Monitor Does

Gate Monitor is an institutional campus monitoring platform that tracks gate entry and exit, attendance, presence, anomalies, emergency muster, and role-based access for students, faculty, staff, workers, operators, and visitors.

## Technical Stack

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
- **Backend:** Next.js API routes (App Router), TypeScript
- **Database:** PostgreSQL (with RLS)
- **Cache:** Redis
- **Authentication:** JWT + session-based
- **Background:** Node worker (autonomous orchestrator)

## Key Capabilities

1. Gate entry/exit tracking with biometric/RFID/OTP
2. Daily face-time ledger (net campus hours per person)
3. Attendance reconciliation (bunking, proxy risk, late check-in detection)
4. Emergency muster roll (accounted/total present)
5. Role-based access control (19 roles)
6. Real-time presence matrix
7. Anomaly queue with closed-loop actions
8. Notifications and escalation chains
9. Audit trail (append-only)
10. Campus topology and spatial policies

## Evidence Base

- Source: repository at /Users/akarsh/monitoring
- Git history: 941812bd (2026-12-12) through initial commit (2026-08-15)
- 200 routes, 200 API endpoints, 200 migrations, 19 roles
