# Gate Operator (Kiosk) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Physical gate desk and turnstile attendant at campus ingress/egress. Frontline operator responsible for identity verification, pass validation, manual entry recording, exception handling, and device health monitoring.
- **Responsibilities:** Scan students/staff ingress/egress, verify passes, record manual entries, handle exceptions, operate PIN kiosk, monitor device health.
- **Institutional Position:** Tier 5 operational role. Reports to supervisor via escalation. Gate assigned via `users.gate_id`.
- **Scope of Authority:** Gated to assigned physical gate (`gateId`).

## 2. Access and Permissions
- **Authorized modules:** operator_kiosk, person_profile.
- **UI routes:** /operator (landing/desk picker), /gate /gate/[gateId] (scanning console), /operator/manual-entry, /operator/pass-verification, /operator/claim, /operator/kiosk-pin, /operator/lookup, /operator/exceptions, /operator/transactions, /operator/gate-records (SSE feed), /operator/stats, /operator/mode, /operator/announcements, /operator/notifications, /operator/password, /operator/mess/token, /operator/mess/special.
- **Access:** PIN-only kiosk session (`/api/operator/kiosk-session`); SSO not live. Auth mode = mock.

## 3. Navigation
- Top-level: /operator (desk picker → assigned gate → scanning console).
- Sub-routes: /operator/* (see above).

## 4. Dashboard
- Purpose: desk retention summaries and quick actions.
- Available information: gate status, pending claims, pending exceptions.
- Available actions: claim gate, manual entry, pass verification, exception report.
- Metrics: gate throughput, IN/OUT counts.

## 5. Page-by-Page Instructions
### /operator
- Purpose: landing page and desk picker. If assigned gate → scanning console; else → claim gate prompt.
- Quick actions + desk retention summary.
### /gate
- Purpose: core scanning console. Camera view, live status, IN/OUT decision buttons (IN/OUT), automatic recommendation heuristics (`recommend()`), pass previews, biometric prompts, geofence warnings.
### /operator/manual-entry
- Purpose: manual entry when barcodes/RFID fail. Enter student roll number or staff ID, select direction IN/OUT, record reasons, log movement.
### /operator/pass-verification
- Purpose: single/batch verification of student gate passes, leave permissions, out-passes.
### /operator/claim
- Purpose: gate claiming workflow — unassigned operators bind to physical gate via gate claim code or supervisor assignment.
### /operator/kiosk-pin
- Purpose: PIN entry for unattended/shared terminals → fast kiosk session via `/api/operator/kiosk-session`.

## 6. Operational Procedures
1. Login as operator (PIN or kiosk session).
2. If unassigned gate, claim a gate via /operator/claim.
3. Operator scanning console: verify student/staff pass → tap IN or OUT → record entry.
4. On failure (bad scan, unknown ID): manual entry / exception reporting.
5. End shift: handover summary / SOP log.

## 7. Notifications and Statuses
- Gate status (open/closed/offline), pending claims, exception alerts, device health warnings.

## 8. Errors and Troubleshooting
- Kiosk Open Refused (426) if TRUSTED_KIOSK_IPS and KIOSK_SESSION_REQUIRE_PIN both unset.
- PIN session failure: PIN required if KIOSK_SESSION_REQUIRE_PIN=true.
- Exception / device fault → escalate to supervisor.

## 9. Role Restrictions
- SSO not live (MOCK/PROTOTYPE). Operator must use kiosk PIN or claim gate.

## 10. Related Roles
- supervisor (escalation), warden (removed, now principal context).

## 11. Verification Requirements
- PIN session flow, gate claim flow, scanning console IN/OUT.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/operator.yaml`, `RBAC.md`, `src/lib/roles.ts` (OPERATOR='operator'), `docs/roles/operator.md`.
