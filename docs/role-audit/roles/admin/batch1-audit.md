# PAGE AUDIT: Admin Alerts + Health + Audit Logs + Sessions (Batch)

## `/admin/alerts`

| Field | Value |
|-------|-------|
| Route | `/admin/alerts` |
| Auth | `GET /api/admin/alerts` → `requiredRole: ["admin","sysadmin"]` |
| Purpose | Security alert triage: list, filter, resolve |

### UI
- **Filter tabs**: `active` / `resolved` / `all` (client-side filter of `Alert[]`)
- **Alert table**: severity-coded rows (`critical`=red, `high`=amber, `medium`=blue, `low`=grey)
- **Resolve button**: `POST /api/admin/alerts` → `withAdminMutation` (CSRF + trusted headers + audit log)
- **Polling**: `usePolling` 30 s
- **KPI cards**: count by severity

### API
- `GET /api/admin/alerts?includeResolved=true` — Supabase service client; reads `alerts` table (`resolved=false` + last 7 days resolved)
- `POST /api/admin/alerts { alertId, resolution? }` — marks resolved + writes `ALERT_RESOLVED` audit entry

### Findings
| ID | Sev | Finding |
|----|-----|---------|
| ALT-01 | Informational | `alerts` table has no row-level scoping — admin sees ALL alerts across all gates/users. Correct for admin. |
| ALT-02 | Low | Resolve action uses `withAdminMutation` (CSRF required). No step-up required for alert resolution. |

---

## `/admin/health`

| Field | Value |
|-------|-------|
| Route | `/admin/health` |
| Auth | `GET /api/admin/overview` (KPI data) + `GET /api/health` |
| Purpose | System health: DB, Redis, services, env |

### Key detail
- D-02 applies here: `checkSystemHealth()` failure → all-OK stub (silent false-healthy)
- The `/admin/health` page itself (if it exists as a standalone route) likely calls `/api/health` directly, which has its own error handling
- `data.command.health` in the overview KPI is the 5-value array: `[caddy, web, db, redis, worker]`

### Findings
| ID | Sev | Finding |
|----|-----|---------|
| HLT-01 | Medium | Same as D-02: when `checkSystemHealth()` throws, the overview reports all-OK. The `/admin/health` page (if separate) may have correct error handling — UNVERIFIED whether it's a standalone page or just the KPI card on overview. |

---

## `/admin/audit-logs`

| Field | Value |
|-------|-------|
| Route | `/admin/audit-logs` |
| Auth | `GET /api/admin/audit-logs` → `requiredRole: ["admin","sysadmin"]` |
| Purpose | Full audit trail with scope filtering |

### Scope Model (VERIFIED)
```
?scope=campus  (default) → admin sees campus-level events (excludes infra-noise actions)
?scope=all             → sysadmin-only; full unfiltered trail
```

The scope check is **DB-verified** (not just the header): line 80 of `audit-logs/route.ts`:
```ts
if (scope === "all") {
  // Verify the caller is actually a sysadmin in the DB
  // (not just the x-user-role header)
}
```

### Findings
| ID | Sev | Finding |
|----|-----|---------|
| AUD-01 | Informational | Admin can only see `scope=campus`; sysadmin sees `scope=all`. This is correctly enforced with a DB role check (not header trust). |
| AUD-02 | Low | No export button in the audit logs page (UI). `GET /api/admin/audit/export` exists as a separate endpoint — admin can trigger export via API but not from the UI. |

---

## `/admin/sessions`

| Field | Value |
|-------|-------|
| Route | `/admin/sessions` |
| Auth | `GET /api/admin/sessions` → `requiredRole: ["admin","sysadmin"]` |
| Purpose | Active session monitoring + revocation |

### UI
- **Session table**: user, device, location, last-activity, status
- **Revoke button**: `DELETE /api/admin/sessions/{id}` → `withAdminMutation`
- **Revoke-all button**: `POST /api/admin/sessions/revoke-all` → `withAdminMutation`

### Findings
| ID | Sev | Finding |
|----|-----|---------|
| SES-01 | Low | `POST /api/admin/sessions/revoke-all` is a destructive action (logs out ALL users) with no step-up requirement. A compromised admin token can DDoS all active sessions. |
| SES-02 | Informational | Sessions show `geo` (IP-based location) and `device` info. Admin can see where all users are connecting from. |
