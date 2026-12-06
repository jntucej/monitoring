# PAGE AUDIT: Admin Gates (/admin/gates)

## Page Identity

| Field | Value | Evidence |
|-------|-------|----------|
| Route | `/admin/gates` | `src/app/(admin)/admin/gates/page.tsx` |
| Entry | KPI card on `/admin/overview` ("Gates Online") | `overview/page.tsx` KPI array |
| Auth | `GET /api/gate/devices` → `requiredRole: ["admin","sysadmin"]`; `POST /api/operator/mode` → `["admin","sysadmin","supervisor"]` + step-up | `gate/devices/route.ts:197`, `operator/mode/route.ts:48` |
| Purpose | Gate device status, live movement, mode control (OPEN/CURFEW/MAINTENANCE) | — |

## UI Components

| # | Component | Data Source | API | Interactive? |
|---|-----------|-------------|-----|--------------|
| 1 | **Gate mode selector** (OPEN / CURFEW / MAINTENANCE) | `GET /api/operator/mode` → `data.mode` | `GET /api/operator/mode` (public, no auth) | Yes — 3 buttons |
| 2 | **Apply mode button** | — | `POST /api/operator/mode` | Yes — requires step-up (fresh password < 5 min) |
| 3 | **Gate device table** | `GET /api/gate/devices` → `GateDevice[]` | `GET /api/gate/devices` (admin+sysadmin) | No (display only) |
| 4 | **Per-gate inspection** | `gateInspection(gate)` → `EntityInspector` | `GET /api/gate/devices` | Yes — row click opens inspector |
| 5 | **Gate create form** | — | `POST /api/admin/gates` | Yes — modal/drawer |
| 6 | **Context situation bar** | `useLiveRefresh` (polls `/api/gate/devices` at 30 s) | same | No |

## Gate Mode Control — Security Model

### `GET /api/operator/mode` (line 6–14 of `operator/mode/route.ts`)

**NO AUTH GUARD.** This is a public endpoint — any unauthenticated caller can read the current gate mode. The mode value is not sensitive (it's one of 3 enum values), but it confirms the system is running.

### `POST /api/operator/mode` (line 48)

- `withMutationGuard` → `withAuthorization` → `requireTrustedHeaders` → `assertCsrf` → `assertFreshStepUp` → handler
- `requiredRole: ["admin", "sysadmin", "supervisor"]` — **supervisor can also change gate mode**
- `requiresStepUp: true` — requires a fresh password re-authentication within the last 5 minutes
- Rate limit: 30 requests / window
- `setGateMode()` writes to `gate_operations` table (or similar)

**Finding G-01 (LOW):** `supervisor` role can change gate mode. This is by design (supervisor is an operational role) but means the admin UI's mode control is accessible to supervisors outside the admin section. The `/admin/gates` page itself is gated to admin+sysadmin, so supervisors cannot reach the UI — they can only call the API directly.

**Finding G-02 (INFORMATIONAL):** `GET /api/operator/mode` is public. The current gate mode (OPEN/CURFEW/MAINTENANCE) is readable without authentication.

## Gate Device Data

### `GET /api/gate/devices`

- `requiredRole: ["admin", "sysadmin"]` — VERIFIED
- Uses **Supabase service client** (bypasses RLS) — reads `movement_logs` + `users` (operators) + recent scan window
- "Online" = gate has a scan within 5 minutes AND `is_active = true`
- Returns `GateDevice[]` with: `gateId`, `gateName`, `operator`, `lastScan`, `todayCount`, `online`

**Finding G-03 (MEDIUM):** `GET /api/gate/devices` uses the **Supabase service client** (bypasses RLS). The `movement_logs` table may contain PII (operator names, scan timestamps). If the service client credentials leak, all movement data is exposed. The admin-only role guard is the only protection.

## Gate CRUD

### `POST /api/admin/gates` (line 169 of `admin/gates/route.ts`)

- `withAdminMutation` → CSRF + audit log
- `requiredRole: ["admin", "sysadmin"]`
- Creates a row in `public.gates`
- Sentinel gate `UNKNOWN` is protected (403 if `gateCode === "UNKNOWN"`)
- Duplicate `gateCode` → 409

### `PATCH /api/admin/gates/{id}`

- Same auth model
- Updates `gates` row (name, location, type, audience, is_active)

## Data Visibility

| Data | Scope | Evidence |
|------|-------|----------|
| All gate devices | Institution-wide | `GET /api/gate/devices` — no department filter |
| Movement logs (today) | All gates | `movement_logs` — no operator scoping |
| Operator assignments | All operators | `users` where `role = 'operator'` |
| Gate mode | Global (single value) | `GET /api/operator/mode` |

## Navigation

| From | To | Trigger |
|------|-----|---------|
| `/admin/gates` | `/admin/gates/{id}` | Row click |
| `/admin/gates` | `/admin/gates/schedule` | "Schedule" link |
| `/admin/gates` | `/admin/gate-device-configuration` | "Device Config" link |
| `/admin/overview` | `/admin/gates` | KPI card |

## Security Findings

| ID | Sev | Finding | Status |
|----|-----|---------|--------|
| G-01 | Low | `supervisor` can call `POST /api/operator/mode` (change gate mode) but has no admin UI to do so. API-only access. | VERIFIED |
| G-02 | Informational | `GET /api/operator/mode` is public (no auth). Current gate mode is readable without login. | VERIFIED |
| G-03 | Medium | `GET /api/gate/devices` uses Supabase service client (bypasses RLS). Movement logs + operator PII accessible to admin+sysadmin only, but service client leak = full exposure. | VERIFIED |
| G-04 | Low | `POST /api/operator/mode` requires step-up (fresh password < 5 min). This is correct — gate mode changes are high-impact. | VERIFIED (by design) |

## Edge Cases

| Case | Behavior |
|------|----------|
| No gates configured | Empty table; "No gates found" state |
| All gates offline | Red badge on KPI; "N offline" hint |
| Mode change fails (step-up expired) | 401 → error flash; user re-authenticates |
| `GET /api/operator/mode` error | `gateMode` stays at default `"OPEN"` |
