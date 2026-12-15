# Institutional User Provisioning

**Step 8 of 14** · Prerequisites: Steps 1–7 complete.

---

## Purpose

Accounts are **pre-provisioned** from the institutional directory (or bulk import) *before* first login. Users do not self-register.

## A. Bulk import

Navigate to **Provisioning** (or call `POST /api/v1/identity/provisioning/imports`).

Each import row must satisfy `ImportRowSchema`:

```json
{
  "institutionalId": "STU-2024-001",
  "email": "student@example.edu",
  "fullName": "Jane Doe",
  "role": "student",
  "department": "CSE",
  "userType": "student"
}
```

| Field | Required | Notes |
|---|---|---|
| `institutionalId` | yes | Stable canonical id; the primary match key for Google linking. |
| `email` | yes | Must be valid; used for the verified-email match. |
| `fullName` | yes | 1–160 chars. |
| `role` | yes | Lowercase role key from the institutional role registry. |
| `department` | no | Free text, ≤120. |
| `userType` | yes | `student` \| `faculty` \| `staff` \| `admin` \| `other`. |

## B. Provisioning defaults

Set in **Identity → Onboarding** (`/api/v1/identity/settings`):

- `provisioningDefaults.defaultStatus` — `provisioned` (or `pending_approval` if admins must approve each account)
- `provisioningDefaults.defaultAcademicYear` — e.g. `2026-27`

## C. Sync (directory refresh)

`POST /api/v1/identity/provisioning/sync` refreshes institutional attributes from the source directory. This is a **reconcile**, not a delete — it updates emails/departments but does not remove accounts.

## Verification

```bash
# Import a small test batch, then confirm the rows exist and are linkable.
GET /api/v1/identity/users?institutionalId=STU-2024-001
```

Each imported account should appear with `status=provisioned`/`pending_approval` and **no** external identity linked yet. First Google sign-in (Step 7) performs the link.
