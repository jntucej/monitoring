# Operator — step-by-step actions (how + what happens + evidence)

Source: `docs/roles/operator.md` (18 pages, 17 API endpoints), `RBAC.md` operator caps,
`CHANGES.md` Phase 5.5 (scan-first desk rewrite), `docs/JNTUH_CEJ_ROLE_HIERARCHY.md` Tier4.

## 1. Establish the operator session
- Unattended kiosk: `/operator/kiosk-pin` → `POST /api/operator/kiosk-session` (PIN or trusted-IP attestation).
  - Result: operator-scoped token installed; session bound to the gate kiosk.
  - Flags: `KIOSK_SESSION_REQUIRE_PIN`, `TRUSTED_KIOSK_IPS` (.env.example).
- Manual login: `/operator` → `/operator/claim` if no assigned gate → `POST /api/operator/claim-gate` with a claim code or supervisor assignment → binds `users.gate_id`.
  - Result: operator lands on "Your gate" hero (claim flow, no auto-redirect to a random gate — CHANGES.md #7).

## 2. Scan a pass at the gate (`operator.scan`)
- How: camera decodes QR/Barcode in a single `all` pass (no scan modes, CHANGES.md #2) → server pre-calcs direction (`recommend()`) → operator taps IN or OUT deliberately.
- Endpoint: `POST /api/gate/scan`.
- What happens: server validates student status, active leaves, curfew → records a `movement_logs` row → result streamed to supervisor monitors via `GET /api/gate/stream` (SSE).
- Result UI: success = 250ms green flash + instant reset; failure = red card that stays until acknowledged (CHANGES.md #5). Entry type resolved from `student_details.current_entry_type` (hosteller fallback on IN); OUT without a picked reason defaults to `daily_outing` (CHANGES.md #4).
- Failure mode: invalid/flagged pass → red card + flag banner; keep the two IN/OUT buttons; exception logged via `operator.exception.log` (`POST /api/gate/events`).

## 3. Verify the leave chain before any manual override
- How: `GET /api/gate/verify-leave-chain`.
- What happens: returns **exactly which link is missing** (deputy_warden / parent / gate operator). If any link missing → gate flag `PENDING`.
- Override: manual override requires **Supervisor + audit reason** (JNTUH control 3).

## 4. Manual entry (`operator.manual-entry`)
- How: `/operator/manual-entry` → enter roll / employee-id + direction (IN/OUT) + reason → `POST /api/operator/manual-entry`.
- What happens: records movement + logs the entry; **flagged for audit** (photo-ID verification expected per best practice).

## 5. Lookup (`operator.lookup`)
- How: `/operator/lookup` → `GET /api/operator/lookup?id=<roll|name|employee-id>` (single identifier, not `?roll=`).
- What happens: returns student details, hostel room, active permission status.

## 6. Batch-verify passes at peak
- How: `POST /api/operator/passes/batch-verify` (single or batch).
- What happens: validates gate passes during peak transit hours.

## 7. Report device health (`operator.cctv.fault` / device health)
- How: `POST /api/operator/gate/device-health` (terminal hardware telemetry); raise a camera fault ticket via the cctv.fault cap.
- What happens: device-health row; fault → maintenance ticket.

## 8. Switch gate mode
- How: `/operator/mode` → `POST /api/operator/mode` (Normal / Curfew / Lockdown / Maintenance / Free Flow).
- What happens: gate operational mode update; affects scan evaluation.

## 9. Review shift transactions / stats
- How: `/operator/transactions` → `GET /api/operator/transactions` (paginated by gate/date/direction); `/operator/stats` for live stats; `/operator/recent-scans/summary` for summary.
- What happens: read-only movement audit for the shift.

## Escalation
- Unresolved passes → Security Supervisor; device issues → SysAdmin (docs/roles/operator.md "Agent persona").

## Cannot do (explicit denies)
- Approve passes (needs HOD / Hostel Manager).
- Modify gate configuration.

## Evidence
- pages + endpoints: `docs/roles/operator.md` §Pages & workflows, §Key API endpoints (verbatim table).
- caps: `RBAC.md` Operator section.
- desk rewrite rules: `CHANGES.md` Phase 5.5.
