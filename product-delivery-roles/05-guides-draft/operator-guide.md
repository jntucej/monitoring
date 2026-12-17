# DRAFT — Operator Instruction Guide
> DRAFT, evidence-assembled from `01-roles/operator.yaml` + `03-actions/operator-actions.md`. Not final copy.

## What you are
Frontline gate desk / turnstile attendant at campus ingress/egress. Your job is identity verification, pass validation, manual-entry recording, exception handling, and device-health monitoring. You are the **most time-critical** role: scan → verify → record → next.

## Setup
1. **Your gate.** You are bound to one physical gate (`users.gate_id`). Unassigned? Use a claim code at `/operator/claim` or get a supervisor assignment. The landing rule is *your gate, never "first active gate"* — no silent bounce.
2. **Kiosk session.** Unattended terminal? Use `/operator/kiosk-pin` (PIN or trusted-IP). Your session is device-bound (a replayed token from another browser is rejected).

## Core loop
1. **Scan.** The camera decodes QR/barcode in one pass. Pre-conditions are computed (`recommend()`).
2. **Confirm deliberately.** Tap **IN** or **OUT**. There is **no auto-confirm** — a deliberate tap is required. Success = short green flash + reset; failure = red card that stays until you acknowledge.
3. **Entry type** is resolved from institutional data (hosteller fallback on IN; OUT without a reason defaults to daily outing). You never pick "hosteller vs day-scholar" at the door.

## When things are not clean
- **Leave chain missing** → `GET /api/gate/verify-leave-chain` tells you exactly which link (deputy warden / parent / gate) is absent. The gate flag is PENDING. **Manual override needs the Supervisor + an audit reason.**
- **Manual entry** (barcode/RFID unreadable) → `/operator/manual-entry`, but it is **flagged for audit** and photo-ID verification is expected. Log it properly.
- **Device fault** → report it (`/api/operator/gate/device-health` + camera fault ticket). Report malfunctions immediately.
- **Peak hours** → batch-verify passes (`/api/operator/passes/batch-verify`).

## Your shift
- Review `/operator/transactions` and `/operator/stats` for the movement log.
- Log shift handover with open items.

## What you cannot do
- **Approve passes** — that's HOD / Hostel Manager / the leave chain.
- **Modify gate configuration.**

## Escalate to
- Unresolved pass → Security Supervisor.
- Device issue → SysAdmin.
- Security/emergency → the Security Supervisor control room.

## What you must know
- Watchlist + photo-verification expectation at scan (current gap: no auto watchlist check / photo compare yet — verify manually).
- Every manual entry is audited.
