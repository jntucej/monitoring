# 03 — Hostel / Student Relationship Audit

## Model as-implemented (3 parallel sources of truth)
1. `students.hostel_block` + `students.room_number` — denormalized on the academic record (3 rows populated).
2. `student_details.hostel_block` + `student_details.room_id (-> hostel_rooms.id)` + `warden_id` — denormalized on the detail record (3 rows for hostel_block).
3. `hostel_room_allotments` (student_id -> users.id, block, room_number, allotted_at/vacated_at) — the **intended** allocation table: **1 row total, 0 vacated** on live DB.
4. `users.assigned_hostel` (text: 'A' / 'Boys Hostel' / '1') + `users.supervised_locations` (array) — per-user hostel scoping for wardens/caretakers (3 values in users).

## Confirmed defects

### D-012 (Critical) — Hostel allocation is effectively unimplemented
- `hostel_room_allotments` holds **1 row** across 1542 students; `hostel_rooms` has **1 room / 0 wardens** across 2 buildings. The "room/bed allocation" relationship is not actually used by the system.
- Mess reminders, night-roll and caretaker summaries key off `student_details.hostel_block` **only** (`sd.hostel_block IS NOT NULL`), so hostel-resident students are identified by a free-text block column that is **98% NULL** (1531/1534).
- Consequence: "hostel-to-student" is a **free-text flag**, not a relational allocation. A student with `hostel_block` set is a hosteller everywhere; a student without it is a day scholar. There is no bed, no occupancy count, no warden link enforced. `hostel_rooms.current_occupancy` (default 0, no trigger) is never maintained because allocations live elsewhere.

### D-013 (High) — Three divergent hostel identifiers
- `student_details.hostel_block` (TEXT: 'A','B','Boys') vs `students.hostel_block` (TEXT, same) vs `users.assigned_hostel` (TEXT: 'A','Boys Hostel','1') — three columns that can disagree, no constraint or trigger keeps them in sync.
- The current live values happen to be consistent **only because only 3 students have any hostel data at all** — a coincidence of empty data, not enforced integrity. The moment real hostel allocation starts, `user.assigned_hostel='Boys Hostel'` and `student_details.hostel_block='B'` are unrelated vocabularies.
- **None of the three is an FK** to `hostel_buildings` / `hostel_rooms` — "block"/"hostel" values are free text, so there is no referential integrity to the actual building/room entities.

### D-014 (Medium) — Hostel relationship is correctly optional but not integrated with class enrollment
- No join exists between `hostel_room_allotments` / `hostel_block` and `classes`/`student_details.year/section`; hostel residence does not gate academic visibility (good) and academic transfers do not propagate to hostel (unverified — no trigger or cron found; see propagation doc).

## What is verified vs unverified
- CONFIRMED (live read-only counts + code read): D-012, D-013.
- UNVERIFIED: whether a warden with `assigned_hostel` actually sees a scoped student list (needs runtime role check; static read of `caretaker/students` route shows it filters by `sd.hostel_block`, not `users.assigned_hostel` — see D-015).

### D-015 (High) — Warden/caretaker scoping uses the wrong column
- `users.assigned_hostel` (the warden's scope marker) is **never joined** to `student_details.hostel_block` in any read path I found; caretaker/night-roll filter on `sd.hostel_block` directly. So the warden scope value and the student hostel value live in two disconnected columns with two different vocabularies; the scoping only works if a human keeps the free-text values aligned by hand.
