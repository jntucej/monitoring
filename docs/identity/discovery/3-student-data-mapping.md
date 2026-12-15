# 3. Student Data Mapping

Maps the institutional student data (live `gate_monitor`) onto the identity
model for SSO. No PII is printed — counts and column names only.

## Source of record
Students are `users` rows with `role='student'` (1,532) extended 1:1 by
`student_details` (1,526). 3 student `users` rows have no `student_details`
row yet.

## Field-by-field mapping (Google SSO → institutional record)

| Institutional field (authoritative) | Source | From Google? | Notes |
|---|---|---|---|
| Account id | `users.id` (uuid) | no | The link target. |
| Institutional id | `users.unique_id` | no | UNIQUE, 0 missing, 0 dup. Displayed as `institutionalId`. |
| Email (login key) | `users.email` | **matched, not written** | Google-verified email is compared to `lower(users.email)`; it does **not** overwrite. |
| Full name | `users.name` | no | Google's `name` claim is informational only; institutional name stays authoritative. |
| Role | `users.role` / `user_roles` | no | Never auto-granted by SSO. |
| Status (eligibility) | `users.status` | no | SSO rejects non-ACTIVE. |
| Academic detail | `student_details` (roll, year, section, batch, department, branch, semester, regulation, admission_date) | no | Read for directory display; never the matching key. |
| Upstream subject | `external_identities.provider_subject` | **yes (stored)** | The stable Google `sub`; permanent external key. |
| Link state | `external_identities.status` | — | linked / unlinked / conflict / pending_approval. |

## The matching key (decision D2)
- **Match on `lower(users.email)`.** It is UNIQUE (0 duplicates), fully
  populated (0 missing), 0 malformed. One user per email → deterministic,
  safe.
- **Never use `student_details.email`.** It is a drifted academic copy:
  1,523/1,526 match `users.email`, **3 rows differ** (orphan/drift). Using it
  would silently link the wrong account.
- The Google **`sub` is the permanent key** stored in
  `external_identities`; email is only the *initial* match.

## Data-quality findings that affect SSO
| Check | Result | Impact |
|---|---|---|
| `users.email` missing | **0** | every account has a match target. |
| `users.email` duplicate | **0** (UNIQUE) | matching is 1:1. |
| `users.email` malformed | **0** | no invalid formats. |
| `users.email` leading/trailing space | **0** | trim is a no-op. |
| `users.email` mixed case | **0** | lower-case match is a no-op but is still the safe rule. |
| Gmail addresses | **1,518** | the bulk of students have Gmail → Google SSO is viable. |
| Institutional (edu) addresses | **30** | some use `.edu.in`/institution domains; still matched on `users.email`. |
| `student_details.email` drift | **3** | do **not** use for matching; flag for reconciliation. |
| `users.unique_id` dup / missing | **0 / 0** | institutional id is clean. |
| faculty `employee_id` missing | **14/14** | staff SSO not ready (out of scope now). |
| `student_details.department` missing | **1/1,526** | one academic gap, cosmetic. |
| `student_details.academic_status` | **0/1,526 populated** | account status lives on `users.status`, not this column. |

## Consequences for the flow
1. First Google sign-in for a student → match `verifiedEmail` to
   `lower(users.email)`.
2. If matched **and** status = ACTIVE → create a *pending* link (admin
   approval). If the same Google `sub` is already linked to another account →
   **conflict** (recorded, surfaced in the Conflicts UI, never auto-resolved).
3. Unknown email → **denied** (no auto-registration).
4. Non-ACTIVE (DISABLED/SUSPENDED/LOCKED) → **denied** until reactivated.
