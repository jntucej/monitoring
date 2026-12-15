# Phase 2 — Institutional Data Profiling

Aggregate, masked data-quality profile of the institutional records that SSO
will attach to. **No PII printed** — only counts, column names, and
distributions. All numbers read live from `gate_monitor` on 2026-12-15.

## Totals
| Metric | Value |
|---|---|
| Total `users` | **1,588** |
| Student records (`role='student'`) | **1,532** |
| Student academic rows (`student_details`) | **1,526** |
| Faculty records (`role='faculty'`) | **14** |
| Staff/employee profile rows | `staff_profiles`=0, `employee_details`=1 |
| Gmail addresses (`users.email`) | **1,518** |
| Institutional (edu) addresses | **30** |

## Email quality (authoritative `users.email`)
| Check | Result |
|---|---|
| Missing email | **0** |
| Malformed (regex `^[^@\s]+@[^@\s]+\.[^@\s]+$`) | **0** |
| Duplicate (case-insensitive) | **0** (enforced by `users_email_key` UNIQUE) |
| Leading/trailing whitespace | **0** |
| Mixed case | **0** |

→ `lower(users.email)` is a **safe, deterministic matching key**: one user per
email, every user has one, none malformed.

## Identifier quality
| Check | Result |
|---|---|
| `users.unique_id` duplicates | **0** |
| `users.unique_id` missing | **0** |
| `users.employee_id` duplicates | **0** |
| Faculty missing `employee_id` | **14 of 14** (staff SSO not ready — out of scope) |

## Status / eligibility
| Check | Result |
|---|---|
| `users.status = ACTIVE` | **1,576** |
| `users.status = DISABLED` | **12** (SSO sign-in must reject) |
| LOCKED / SUSPENDED | **0** |
| `student_details.academic_status` populated | **0 of 1,526** (the column is unused; account status lives on `users.status`) |
| Graduated / inactive (academic) | **0** |

## Academic detail coverage (`student_details`)
| Check | Result |
|---|---|
| Missing `department` | **1 of 1,526** (cosmetic) |
| Missing `roll` | **0** |
| `email` drift vs `users.email` | **3 rows** (do **not** use `student_details.email` for matching) |

## Normalization for matching
- **Trim** whitespace: no-op (0 rows have padding).
- **Lower-case** for comparison: no-op (0 mixed-case rows) but still the safe rule.
- **Format-validate**: 0 malformed.
- **Preserve** original institutional casing/display: matching is case-insensitive
  but stored/displayed values come from `users`, never from the Google claim.

## Conclusions for SSO
1. The dataset is clean enough for deterministic email matching with **no**
   reconciliation pass required before launch.
2. **1,518 Gmail** students → Google SSO is the right primary method for the
   large majority; the 30 institutional-domain emails still match on
   `users.email`.
3. The 12 DISABLED users + the 3 `student_details.email` drifts are the only
   watch items; none block the SSO path.
4. Staff SSO is **not ready** (14/14 faculty missing `employee_id` + empty
   `staff_profiles`) — deferred, recorded as a milestone, not a blocker.
