# PAGE AUDIT: Admin Lockdown (/admin/lockdown)

## Page Identity

| Field | Value | Evidence |
|-------|-------|----------|
| Route | `/admin/lockdown` | `src/app/(admin)/admin/lockdown/page.tsx` |
| Entry | No direct nav link found in admin UI; accessible via direct URL | — |
| Auth | `GET /api/admin/lockdown` → `READ_ROLES: [admin,sysadmin,principal,supervisor,operator]` | `lockdown/route.ts:271` |
| Purpose | Emergency campus lockdown: broadcast, approve (two-person rule), lift | — |

## UI Components

| # | Component | Data Source | API | Interactive? |
|---|-----------|-------------|-----|--------------|
| 1 | **Active lockdown banner** | `GET /api/admin/lockdown` → `data` (single active rule) | `GET /api/admin/lockdown` | No (display) |
| 2 | **Broadcast form** | `draft.scope` (default "all-gates"), `draft.message` | `POST /api/admin/lockdown` | Yes — confirm dialog before submit |
| 3 | **Lift button** | `active.id` | `DELETE /api/admin/lockdown` | Yes — confirm dialog + lift_reason required |
| 4 | **Scope selector** | `draft.scope` (dropdown: "all-gates" or specific) | — | Yes |
| 5 | **Message textarea** | `draft.message` | — | Yes (required for POST) |

## Backend Authorization Model (Full Detail)

### Role Split

| Operation | Roles | Status Outcome | Step-up? |
|-----------|-------|---------------|----------|
| **GET** (read) | `admin, sysadmin, principal, supervisor, operator` | — | No |
| **POST** (create) | `admin, sysadmin, principal, supervisor` | See below | No |
| **PATCH** (approve) | `principal` only | `ACTIVE` | **Yes** (5 min password) |
| **DELETE** (lift) | `principal, vice_principal (delegated), sysadmin (break-glass)` | `LIFTED` | **Yes** (5 min password) |

### POST Status Logic (the two-person rule)

```
role === "principal"
  → status = "ACTIVE", approved_by = self  (principal can self-approve)

role === "admin" | "supervisor"
  → campus-wide: status = "PENDING_PRINCIPAL"  (requires principal co-sign)
  → narrow:     status = "ACTIVE" (time-boxed; still principal-liftable)

role === "sysadmin"
  → campus-wide: status = "PENDING_PRINCIPAL"
  → narrow:     status = "ACTIVE" (time-boxed)
```

**Key insight:** Admin CANNOT self-activate a campus-wide lockdown. It parks as `PENDING_PRINCIPAL` until the principal approves via `PATCH`. This is the two-person control.

### DELETE Authority (Lift)

```
role === "principal"
  → canLift = true  (direct authority)

role === "vice_principal"
  → canLift = hasActiveDelegation(userId, "vice_principal")
              (requires an active, non-expired delegation record)

role === "sysadmin"
  → canLift = true  (break-glass; audit trail records the override)

all other roles
  → 403 FORBIDDEN
```

**Finding LKD-01 (INFORMATIONAL):** `operator` is in `READ_ROLES` but NOT in `CREATE_ROLES` or `LIFT_ROLES`. Operators can **see** the active lockdown state (for gate enforcement) but cannot initiate or lift. This is correct — operators execute the lockdown, they don't control it.

**Finding LKD-02 (MEDIUM):** `sysadmin` can lift a campus lockdown without principal sign-off (break-glass). The audit trail records this, but there is no second-confirmation step. A compromised sysadmin token = instant lockdown lift. The step-up requirement (5 min password) mitigates stolen-cookie attacks but not a compromised sysadmin account.

**Finding LKD-03 (LOW):** The admin UI (`/admin/lockdown`) only shows the **single most recent** lockdown (`body?.data ?? null`). The API returns **all rules** (active + pending + auto-expired). The UI does not show the pending list or the approve button — admin cannot approve a `PENDING_PRINCIPAL` rule from this page. Only the principal's UI (`/principal/lockdown` or equivalent) can approve.

### Two-Person Rule — Complete Chain

```
1. Admin clicks "Broadcast" → POST /api/admin/lockdown { scope_type: "campus" }
   → status = "PENDING_PRINCIPAL", approved_by = null
   → broadcastLockdownEvent("created") → operators see "pending" state

2. Principal sees PENDING rule in their console → PATCH /api/admin/lockdown { id }
   → requiresStepUp (5 min password)
   → status = "ACTIVE", approved_by = principal_id
   → broadcastLockdownEvent("approved") → gates enforce immediately

3. To lift: DELETE /api/admin/lockdown { id, lift_reason }
   → principal (direct) / vice_principal (delegated) / sysadmin (break-glass)
   → requiresStepUp
   → status = "LIFTED"
   → broadcastLockdownEvent("lifted")
```

## Data Visibility

| Data | Who Can See | Scope |
|------|-------------|-------|
| All lockdown rules (active + pending + expired) | admin, sysadmin, principal, supervisor, operator | All rules, no filtering |
| `initiated_by`, `approved_by` (user IDs) | Same as above | Full |
| `public_message` (the message shown on gates) | Same as above | Full |
| `target_values` (which gates/buildings) | Same as above | Full |

## Navigation

| From | To | Trigger |
|------|-----|---------|
| `/admin/lockdown` | (no exit links in page) | — |
| `/admin/overview` | `/admin/lockdown` | No direct link found — UNVERIFIED entry point |

**Finding LKD-04 (LOW):** No navigation link to `/admin/lockdown` found in the admin UI (not in QuickActions, not in KPI cards). Accessible only via direct URL or a link from another admin page. This is a dead-end with no in-app entry point.

## Security Findings

| ID | Sev | Finding | Status |
|----|-----|---------|--------|
| LKD-01 | Informational | Operators can READ lockdown state but not create/lift. Correct by design. | VERIFIED |
| LKD-02 | Medium | Sysadmin break-glass lift has no second-confirmation. Compromised sysadmin token + fresh password = instant lockdown lift. Step-up mitigates cookie theft but not account compromise. | VERIFIED |
| LKD-03 | Low | Admin UI shows only single active lockdown; no pending list, no approve button. Admin cannot complete the two-person rule from this page. | VERIFIED |
| LKD-04 | Low | No in-app navigation link to `/admin/lockdown`. Dead-end page. | VERIFIED |

## Edge Cases

| Case | Behavior |
|------|----------|
| No active lockdown | `active = null` → "No active lockdown" empty state |
| `PENDING_PRINCIPAL` rule exists | `GET` returns it; admin UI shows it as active (UI does not distinguish pending vs active in the banner) |
| Lift without `lift_reason` | 400 `MISSING_LIFT_REASON` |
| Vice-Principal without delegation | 403 "No active delegation" |
| Auto-expired narrow lockdown | Still returned by `GET` (status shows expired); no action needed |
