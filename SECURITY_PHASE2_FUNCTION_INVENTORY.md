# SECURITY PHASE 2 — FUNCTION INVENTORY

Source: live `seciso` catalog after M5 + M6 applied (2027-01-02T09:36Z).
All 44 `SECURITY DEFINER` functions in `public` schema are listed below.

## Catalog summary (verified live)

| Metric | Value |
|---|---|
| Total DEFINER fns (public) | 44 |
| `proconfig IS NULL` (unpinned) | **0** |
| `proacl IS NULL` (PUBLIC-executable) | **0** |
| Owner | `supabase_admin` (all) |
| P0 (write/data-mutating) fns | 4: `create_user_with_auth` ×2, `delete_user_with_auth`, `process_location_scan` |
| Converted to INVOKER (M5) | 10 read-only fns |

## P0 functions (session_user + auth_verified + role gated)

| Function | Signature | Gate | Notes |
|---|---|---|---|
| `create_user_with_auth` | (text,text,text,text,text,text,uuid[],text,text,boolean,text,text) → uuid | `session_user='gate_app'` AND `app.auth_verified='1'` AND role check | INSERT into users |
| `create_user_with_auth` | (text,text,text,text,text) → uuid (overload) | same as above | overload variant |
| `delete_user_with_auth` | (uuid) → boolean | `session_user='gate_app'` AND `app.auth_verified='1'` AND role=`sysadmin` AND not-self | DELETE from users; D-4 exception fix applied |
| `process_location_scan` | (uuid,uuid,varchar,varchar,uuid,varchar,uuid,varchar,timestamptz,boolean,int) → TABLE | `session_user='gate_app'` AND `app.auth_verified='1'` | writes movement_logs |

## INVOKER conversions (M5, read-only, no DEFINER escalation)

| Function | Reason |
|---|---|
| `is_sysadmin` | read-only check, no write; no DEFINER needed |
| 9 other read-only fns | SELECT-only; no DEFINER escalation needed |

(See `security_005_definer_rescope.sql` for the full 10-fn list.)

## M6 new function

| Function | Signature | Owner | Purpose |
|---|---|---|---|
| `gate_reset_identity` | () → void | `supabase_admin` | Clears all `app.*` security GUCs + `RESET ROLE`. Called on every pool release. |
| `enqueue_email` | (uuid,text,text,text,text,boolean) → uuid | `supabase_admin` (DEFINER, runs as `gate_notif_producer`) | Secure notification producer: `session_user='gate_app'` + `app.auth_verified='1'` + allowlisted producer_type + server-resolved recipient + bounded payload |

## GUC-trusting functions identified (M5 review)

5 functions that read identity from GUCs (`app.current_user_id`, `app.role`,
`app.auth_verified`) were identified. The P0 subset (4 fns above) now gate on
`app.auth_verified` before trusting any GUC. The remaining GUC-trust sites
(`auth.uid()` after M6 hardening; `feature_flags` write policy) are governed
by the M6 `auth.uid()` gate and the RLS write policies respectively.

## search_path pinning

All 44 DEFINER fns now carry an explicit `SET search_path = ...` clause.
Pinning prevents temporary-object shadowing and implicit-object-resolution
attacks (a malicious `pg_temp` object would not be resolved ahead of
`pg_catalog`).

## Callers (direct + indirect)

| Function | Direct callers | Indirect / trigger callers |
|---|---|---|
| `create_user_with_auth` | app auth route (Workstream C) | none |
| `delete_user_with_auth` | app admin route | none |
| `process_location_scan` | gate-scan API | RFID reader integration |
| `gate_reset_identity` | `postgres.ts` pool release (M6) | none |
| `enqueue_email` | `notification-service.ts` `sendEmailNotification` (Workstream C) | none |
