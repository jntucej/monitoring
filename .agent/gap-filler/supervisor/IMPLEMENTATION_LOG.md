# Implementation Log — Supervisor gap-filler

## Resolved

1. Gate device replace: "Replace" action in OpsCompliancePanel device row → calls /api/supervisor/gates/devices/replace.
2. Guard live location + dispatch: /api/operator/location (guard ping), /api/student/security-presence (student request → nearest guard), /api/supervisor/guards/live (supervisor view), LiveGuardsPanel on /supervisor/team/shifts.
3. Guard post schedule (/supervisor/team/posts): gate + guard dropdown per post (one-click), assigning a guard also binds the gate to that operator (users.gate_id); QR scan-to-assign (camera, auto-assigns first open post); add post (supervisor/sysadmin) with gate choice; temporary-vs-permanent flag, delete temporary only, export CSV, audit trail table; /api/supervisor/guard-posts GET/POST/PATCH/DELETE + /audit GET; migrations + guard_post_audit table.
4. Hostel + gender scoping on posts (hostel_id, gender_scope All/Male/Female/Mixed).
5. ID QR codes: IdQrCard on operator profile + supervisor profile.
6. Operator auto location pinger: OperatorLocationPinger on operator home (watchPosition → /api/operator/location).
7. Operator SecurityPresencePanel popup + history on operator home; /api/operator/security-presence (distance/bearing).
8. Student RequestSecurityPresence button on student profile; /api/student/security-presence.
9. Supervisor security presence history page /supervisor/security/presence + /api/supervisor/security-presence/history; nav link "Presence history".
10. Unified one-click navigation grid on existing /supervisor page (all 20 surfaces) — no new page created.
11. Breadcrumbs added to all supervisor sub-pages for consistent navigation depth.

## Remaining

- Supervisor→department feedback loop (future, low priority).