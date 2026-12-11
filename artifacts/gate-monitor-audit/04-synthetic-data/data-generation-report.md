# Phase 5 — Synthetic Data Generation & Validation

**Status:** COMPLETE (data committed to local `gate_monitor`)
**Scope:** Local isolated DB only. No production data. All records synthetic.

## What was generated

| Entity | Count | Notes |
|---|---|---|
| `users` (role=student) | **+3000** (3013 total) | `25CC1S0100..25CC1S4000` format rolls (regex-valid) |
| `student_details` | **+2997** (3010 total) | 3 skipped due to global `roll` unique collision with seed |
| `gate_device_events` | **+3000** | `OK` / `PENDING` / `FAULT` mix, 4 synthetic gate devices |
| `gate_devices` | **+4** | one per existing gate, `serial=SYN-GATE-<id>` |

## Edge cases embedded (to expose filter/sort/search/dashboard behaviour)

- **111 SUSPENDED** students (`users.status`)
- **156 DEBARRED** + some SUSPENDED `academic_status` (in `student_details`)
- **230 FAULT** gate events, rest OK/PENDING
- **10 distinct departments** across the bulk
- `gender` = male/female, `student_type` = HM/DM/HF/DF, `current_entry_type` = hosteller/day_scholar (all check-constraint-valid)
- admission dates spread over 60–360 days; DOB spread 16–20 years

## Schema constraints honoured

Discovered and satisfied during generation:
- `student_details.academic_status` ∈ {`SUSPENDED`,`DEBARRED`,`LATERAL_JOIN`}
- `student_details.student_type` ∈ {`HM`,`HF`,`DM`,`DF`}
- `student_details.gender` ∈ {`male`,`female`} (lowercase)
- `student_details.current_entry_type` ∈ {`hosteller`,`day_scholar`}
- `student_details.roll` matches `^[0-9]{2}[A-Za-z]{2}(1A|5A|1D|1S)[0-9A-Za-z]{4}$`
- `users.id` is `uuid NOT NULL` — bulk ids derived via `md5('synstudent_<g>@cej.example')::uuid`
- `gate_device_events` columns: `id, device_id, gate_id, fault_code, status, payload, occurred_at`

## Validation

- Post-generation counts verified via `SELECT count(*)` (above).
- All inserts committed in a single transaction per entity group; the final batch used
  `WHERE NOT EXISTS (SELECT 1 FROM users/students …)` to skip roll collisions with the
  pre-existing 13 seed students, then `COMMIT` cleanly.
- Bulk students have `password_hash = NULL` (not login-able) — correct: they are records,
  not identities. The 3 top-role test identities (admin/sysadmin/principal) retain `123` hashes.

## Reusable artefact

Generation SQL saved at `/tmp/synthetic_final4.sql` (idempotent, `ON CONFLICT DO NOTHING`).
Re-run any time: `docker exec -i gate_postgres psql -U postgres -d gate_monitor < /tmp/synthetic_final4.sql`

## Known limitation

- 3 of 3000 `student_details` rows were skipped (roll collision with the seed set).
  Net bulk detail rows = 2997, not 3000. Acceptable for pagination/chart exposure
  (2997 ≫ 13 baseline).
