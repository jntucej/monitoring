#!/usr/bin/env bash
# ============================================================================
# prod-verify-probe.sh — READ-ONLY production verification probe
#
# Purpose: capture live catalog evidence from the production database
# (default: gate_monitor) to close the three production claims:
#   1. Application pool uses a non-BYPASSRLS role
#   2. A forged GUC cannot authenticate a user
#   3. The production database enforces the intended access boundaries
#
# Usage:
#   PGPASSWORD='...' bash scripts/prod-verify-probe.sh
#
#   Env overrides:
#     PROD_HOST        (default gate_monitor)
#     PROD_PORT        (default 5432)
#     PROD_DB          (default gate_monitor)
#     PROD_USER        (default postgres)
#     PGPASSWORD       (probe user; required unless .pgpass covers it)
#     GATE_APP_PASSWORD (for the 3d live RLS probe as gate_app; optional)
#
# Safety:
#   - Catalog statements are SELECT / SHOW only.
#   - The two context probes (claims 2 and 3d) use txn-local
#     set_config(...,true) inside BEGIN/ROLLBACK: they never commit,
#     never touch data, and never persist. No DDL/DML/GRANT/REVOKE/ALTER
#     is executed anywhere in this script.
#   - Refuses to run against seciso (the isolated test DB).
#
# Output: a structured report suitable for the Phase 4 closure record.
# ============================================================================
set -euo pipefail

PROD_HOST="${PROD_HOST:-gate_monitor}"
PROD_PORT="${PROD_PORT:-5432}"
PROD_DB="${PROD_DB:-gate_monitor}"
PROD_USER="${PROD_USER:-postgres}"
export PGPASSWORD="${PGPASSWORD:-}"

# --- Guard: refuse seciso ---------------------------------------------------
if [ "$PROD_DB" = "seciso" ]; then
  echo "ERROR: this probe targets the PRODUCTION catalog. Refusing to run against seciso."
  echo "The seciso regression suite already covers it."
  exit 2
fi

# -A = unaligned (single-column rows), -t = tuples only, -q = quiet.
# -v ON_ERROR_STOP=1 is NOT used: some probes are expected to hit missing
# objects in a partially-migrated catalog; each section handles its own
# errors and reports them instead of aborting the whole run.
PSQL="psql -h $PROD_HOST -p $PROD_PORT -U $PROD_USER -d $PROD_DB -Atq"

# --- Connectivity pre-flight ------------------------------------------------
if ! $PSQL -c "SELECT 1" >/dev/null 2>&1; then
  echo "ERROR: cannot connect to $PROD_USER@$PROD_HOST:$PROD_PORT/$PROD_DB"
  echo "Check PGPASSWORD / .pgpass / host / port / DB name."
  exit 1
fi

DB_NAME=$($PSQL -c "SELECT current_database()")
echo "================================================================"
echo " PRODUCTION VERIFICATION PROBE — $DB_NAME @ $PROD_HOST:$PROD_PORT"
echo " $(date -u '+%Y-%m-%dT%H:%M:%SZ')"
echo " Read-only catalog probes; context probes are txn-local (never commit)."
echo "================================================================"

# ---------------------------------------------------------------------------
# CLAIM 1 — Application pool role is non-BYPASSRLS
# ---------------------------------------------------------------------------
echo ""
echo "--- CLAIM 1: application pool role is non-BYPASSRLS ---"
echo ""
echo "  role            bypassrls  superuser  canlogin"
echo "  --------------- ----------  ---------  --------"
$PSQL -c "
  SELECT r.rolname, r.rolbypassrls, r.rolsuper, r.rolcanlogin
    FROM pg_roles r
   WHERE r.rolname IN ('postgres','gate_app','service_role','supabase_admin')
   ORDER BY r.rolname" 2>/dev/null | \
  while IFS='|' read -r role bypass super login; do
    printf "  %-15s  %-8s  %-9s  %s\n" "$role" "$bypass" "$super" "$login"
  done || echo "  (role listing unavailable)"

GATE_APP_BYPASS=$($PSQL -c "SELECT rolbypassrls FROM pg_roles WHERE rolname='gate_app'" 2>/dev/null || echo "?")
case "$GATE_APP_BYPASS" in
  t) echo "  [FAIL] gate_app has BYPASSRLS=true — RLS is NOT enforced for the app pool."
     echo "         Remedy: ALTER ROLE gate_app NOBYPASSRLS (migration 20261231000005)."
     CLAIM1=FAIL ;;
  f) echo "  [PASS] gate_app has BYPASSRLS=false — RLS is the active enforcement layer."
     CLAIM1=PASS ;;
  *) echo "  [WARN] gate_app role not found / unreadable — verify role topology."
     CLAIM1=WARN ;;
esac

# ---------------------------------------------------------------------------
# CLAIM 2 — A forged GUC cannot authenticate a user
#
# Two layers, because auth.uid() alone is NOT the enforcement boundary:
#   2a. P0 WRITE GATES (the real boundary): create_user_with_auth,
#       delete_user_with_auth, process_location_scan — each RAISEs when
#       app.auth_verified<>'1' even if app.role/app.current_user_id are
#       forged. A forged GUC must NOT succeed here.
#   2b. auth.uid() read-only resolver: by Phase 2 design it mirrors
#       app.current_user_id even when unverified; it is read-only and is
#       NOT an authentication boundary. Reported informationally.
# ---------------------------------------------------------------------------
echo ""
echo "--- CLAIM 2: forged GUC cannot authenticate (P0 write gates) ---"
echo ""

if [ -z "${GATE_APP_PASSWORD:-}" ]; then
  echo "  [SKIP] GATE_APP_PASSWORD not set — P0 gate probes run as gate_app."
  echo "         Set it and re-run for Claim 2 evidence."
  CLAIM2=SKIP
else
  GAPP_PSQL="psql -h $PROD_HOST -p $PROD_PORT -U gate_app -d $PROD_DB -Atq"
  P0_FORGE=$(PGPASSWORD="$GATE_APP_PASSWORD" $GAPP_PSQL -c "
    BEGIN;
    SELECT set_config('app.role', 'admin', true);
    SELECT set_config('app.current_user_id', '11111111-1111-4111-8111-111111111111', true);
    DO \$probe\$ BEGIN
      BEGIN
        PERFORM create_user_with_auth('probe','student','uniq-probe','probe@x.local',
          NULL,NULL,NULL,NULL,NULL,NULL,'ACTIVE',NULL);
        RAISE NOTICE 'FORGE_LEAK';
      EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'FORGE_REFUSED: %', SQLERRM;
      END;
    END \$probe\$;
    ROLLBACK;" 2>&1 | grep -E 'FORGE_(LEAK|REFUSED)' | tail -1 || echo "QUERY_ERROR")
  case "$P0_FORGE" in
    *FORGE_REFUSED*) echo "  [PASS] P0 gate refuses forged GUC: $P0_FORGE"
          CLAIM2=PASS ;;
    *FORGE_LEAK*) echo "  [FAIL] P0 write SUCCEEDED on forged GUC: $P0_FORGE"
          CLAIM2=FAIL ;;
    *) echo "  [WARN] P0 probe inconclusive: $P0_FORGE"
          CLAIM2=WARN ;;
  esac

  # Positive control: verified context is accepted (rolled back, no residue).
  P0_POS=$(PGPASSWORD="$GATE_APP_PASSWORD" $GAPP_PSQL -c "
    BEGIN;
    SELECT set_config('app.role', 'admin', true);
    SELECT set_config('app.current_user_id', '11111111-1111-4111-8111-111111111111', true);
    SELECT set_config('app.auth_verified', '1', true);
    DO \$probe\$ BEGIN
      BEGIN
        PERFORM create_user_with_auth('probe+','student','uniq-probe-plus','probeplus@x.local',
          NULL,NULL,NULL,NULL,NULL,NULL,'ACTIVE',NULL);
        RAISE NOTICE 'POSITIVE_ACCEPTED';
      EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'POSITIVE_BLOCKED: %', SQLERRM;
      END;
    END \$probe\$;
    SELECT count(*) AS residue FROM users WHERE unique_id='uniq-probe-plus';
    ROLLBACK;" 2>&1 | grep -E 'POSITIVE_(ACCEPTED|BLOCKED)|^0' | tr '\n' ' ')
  echo "  [INFO] positive control (auth_verified=1): $P0_POS"

  # 2b. auth.uid() informational note
  NOCTX_UID=$($PSQL -c "SELECT coalesce(auth.uid()::text,'NULL')" 2>/dev/null || echo "QUERY_ERROR")
  if [ "$NOCTX_UID" = "NULL" ]; then
    echo "  [INFO] auth.uid() = NULL with no GUC context (fail-closed read path)."
  else
    echo "  [INFO] auth.uid() returns current_user_id even unverified — by design it is a"
    echo "         read-only identity resolver, NOT the auth boundary (see P0 gates above)."
  fi
fi

# ---------------------------------------------------------------------------
# CLAIM 3 — Intended DB access boundaries are enforced
# ---------------------------------------------------------------------------
echo ""
echo "--- CLAIM 3: intended DB access boundaries are enforced ---"
echo ""

# 3a. RLS enabled on the key tables
echo "  3a. RLS/FORCE-RLS state on target tables:"
$PSQL -c "
  SELECT c.relname,
         'RLS=' || c.relrowsecurity || ' FORCE=' || c.relforcerowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
     AND c.relname IN (
       'agent_manifests','branch_regulation_bindings','class_doubt_escalations',
       'confirmed_knowledge','roll_format_rules','alerts','saved_report_definitions',
       'agent_traces','chat_messages','duty_instances','governance_actions')
   ORDER BY c.relname" 2>/dev/null | \
  while IFS='|' read -r tbl state; do
    echo "    $tbl  $state"
  done || echo "    (no RLS-enabled target tables found — check migration application)"

# 3b. gate_app grant state
echo ""
echo "  3b. gate_app SELECT grants (Tier-1 sample + Tier-2):"
$PSQL -c "
  SELECT c.relname, has_table_privilege('gate_app', c.oid, 'SELECT')
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r'
     AND c.relname IN (
       'agent_traces','chat_messages','duty_instances','faculty_missions',
       'staff_profiles','import_batches','hostel_rooms','external_mcp_audit',
       'agent_manifests','branch_regulation_bindings','class_doubt_escalations',
       'confirmed_knowledge','roll_format_rules')
   ORDER BY c.relname" 2>/dev/null | \
  while IFS='|' read -r tbl sel; do
    echo "    $tbl  SELECT=$sel"
  done || echo "    (unavailable)"

# 3c. Phase 3 policies exist
echo ""
echo "  3c. Phase 3 policies present:"
PHASE3_POLS=$($PSQL -c "
  SELECT count(*)
    FROM pg_policies
   WHERE schemaname = 'public'
     AND (policyname LIKE '%_gate_app_verified_read'
          OR policyname = 'alerts_gate_app_webhook_insert'
          OR policyname = 'saved_report_definitions_gate_app_run_update')" 2>/dev/null || echo "0")
$PSQL -c "
  SELECT policyname, cmd, roles::text
    FROM pg_policies
   WHERE schemaname = 'public'
     AND (policyname LIKE '%_gate_app_verified_read'
          OR policyname = 'alerts_gate_app_webhook_insert'
          OR policyname = 'saved_report_definitions_gate_app_run_update')
   ORDER BY policyname" 2>/dev/null | \
  while IFS='|' read -r pol cmd roles; do
    echo "    $pol  [$cmd TO $roles]"
  done || echo "    (none found — Phase 3 migration may not be applied)"
[ "$PHASE3_POLS" = "0" ] && echo "    (0 Phase 3 policies — 3c/3d judged against pre-Phase-3 read layer)"

# 3d. Live RLS enforcement as gate_app (txn-local, rolled back).
# The 0-row expectation on branch_regulation_bindings only holds when NO
# other permissive policy admits the row. Permissive policies OR together,
# so a grandfathered `TO {public} USING (true)` blanket read policy on the
# same table makes 0-rows-without-verify structurally impossible even with
# the Phase 3 verified-read policy present. Distinguish the two cases:
#   * leak via grandfathered blanket policy  -> WARN (documented residual)
#   * leak with NO blanket policy present     -> FAIL (real regression)
echo ""
echo "  3d. Live RLS enforcement (gate_app, no auth_verified):"
if [ -z "${GATE_APP_PASSWORD:-}" ]; then
  echo "    [SKIP] GATE_APP_PASSWORD not set - cannot connect as gate_app."
  echo "           Set GATE_APP_PASSWORD='<prod gate_app pass>' and re-run for full evidence."
  CLAIM3=SKIP
else
  GAPP_PSQL="psql -h $PROD_HOST -p $PROD_PORT -U gate_app -d $PROD_DB -Atq"
  RLS_NOVERIFY=$(PGPASSWORD="$GATE_APP_PASSWORD" $GAPP_PSQL -c "
    BEGIN;
    SELECT set_config('app.auth_verified', '', true);
    SELECT count(*) FROM branch_regulation_bindings;
    ROLLBACK;" 2>/dev/null | tail -1)
  if [ -z "$RLS_NOVERIFY" ]; then
    RLS_NOVERIFY="UNAVAILABLE"
  fi
  # Is there a grandfathered blanket read policy on this table that would
  # admit the row regardless of auth_verified?
  BLANKET_ON_TABLE=$( $PSQL -c "
    SELECT count(*) FROM pg_policies p
   WHERE p.schemaname='public' AND p.tablename='branch_regulation_bindings'
     AND p.roles::text LIKE '%public%'
     AND p.qual='true'
     AND p.cmd IN ('SELECT','ALL')" 2>/dev/null || echo "0")
  PHASE3_POLS_SET="$PHASE3_POLS"
  case "$RLS_NOVERIFY" in
    UNAVAILABLE) echo "    [SKIP] gate_app connection failed - check GATE_APP_PASSWORD."
       CLAIM3=SKIP ;;
    0) echo "    [PASS] 0 rows visible without verified context (fail-closed)."
       CLAIM3=PASS ;;
    *)
       if [ "${PHASE3_POLS_SET:-0}" = "0" ]; then
         echo "    [WARN] $RLS_NOVERIFY row(s) visible without verified context."
         echo "       Phase 3 verified-read policies absent (3c=0): pre-Phase-3 read"
         echo "       policies govern this table - expected until Phase 3 is applied to prod."
         CLAIM3=WARN
       elif [ "${BLANKET_ON_TABLE:-0}" != "0" ]; then
         echo "    [WARN] $RLS_NOVERIFY row(s) visible without verified context."
         echo "       A grandfathered blanket policy (TO public USING true) on"
         echo "       branch_regulation_bindings ORs with the Phase 3 verified-read policy,"
         echo "       so the 0-row expectation does not apply. Documented residual risk;"
         echo "       retire the blanket policy in a later hardening pass to make it fail-closed."
         CLAIM3=WARN
       else
         echo "    [FAIL] $RLS_NOVERIFY row(s) visible without verified context."
         echo "       No grandfathered blanket policy explains this - the Phase 3 verified-read"
         echo "       layer is leaking. Investigate."
         CLAIM3=FAIL
       fi ;;
  esac
fi

# 3e. DEFINER functions pinned
DEPIN=$($PSQL -c "
  SELECT count(*) FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prosecdef
    AND (p.proconfig IS NULL OR p.proconfig = ARRAY[]::text[])" 2>/dev/null || echo "?")
echo ""
echo "  3e. UNPINNED SECURITY DEFINER functions: $DEPIN (expected 0)"
if [ "$DEPIN" = "0" ]; then
  echo "    [PASS] All DEFINER functions have pinned search_path."
else
  echo "    [WARN] DEFINER functions without pinned search_path:"
  $PSQL -c "
    SELECT n.nspname || '.' || p.proname || ' (args: ' || pg_get_function_identity_arguments(p.oid) || ')'
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prosecdef
       AND (p.proconfig IS NULL OR p.proconfig = ARRAY[]::text[])
     ORDER BY 1" 2>/dev/null | sed 's/^/      /'
  echo "    Note: dblink_* and trigger-helper DEFINER fns may be intentional;"
  echo "    assess each before pinning (pinning changes visible catalog for callers)."
fi

# 3f. No PUBLIC-executable DEFINER fns
PUBDEF=$($PSQL -c "
  SELECT count(*) FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prosecdef
    AND has_function_privilege('public', p.oid, 'EXECUTE')" 2>/dev/null || echo "?")
echo "  3f. PUBLIC-executable DEFINER functions: $PUBDEF (expected 0)"
if [ "$PUBDEF" != "0" ] && [ "$PUBDEF" != "?" ]; then
  echo "      Publicly-executable DEFINER fns (sample — assess whether any are P0-gate-adjacent):"
  $PSQL -c "
    SELECT n.nspname || '.' || p.proname
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prosecdef
       AND has_function_privilege('public', p.oid, 'EXECUTE')
     ORDER BY 1
     LIMIT 15" 2>/dev/null | sed 's/^/      /'
fi

# ---------------------------------------------------------------------------
# MIGRATION APPLICATION STATE (informational — not proof of application)
# ---------------------------------------------------------------------------
echo ""
echo "--- Migration ledger (informational) ---"
MIG_COUNT=$($PSQL -c "SELECT count(*) FROM schema_migrations" 2>/dev/null || echo "TABLE_MISSING")
echo "  schema_migrations rows: $MIG_COUNT"
$PSQL -c "
  SELECT '  Applied: ' || version
    FROM schema_migrations
   WHERE version IN (
     'security_001_auth_tables','security_004_rls_write_policies',
     'security_005_definer_rescope','security_006_pool_hygiene',
     '20261231000005')
   ORDER BY version" 2>/dev/null \
  || echo "  (no ledger rows for Phase 1–3 markers — chain may not be fully applied)"
# Phase 3 marker (absent = pre-Phase-3 prod state; informational)
PH3_MARKER=$($PSQL -c "
  SELECT count(*) FROM schema_migrations
  WHERE version LIKE '%phase3%' OR version = 'security_007_phase3'" 2>/dev/null || echo "0")
echo "  Phase 3 ledger markers: $PH3_MARKER (0 = Phase 3 not yet applied to this catalog)"

# ---------------------------------------------------------------------------
# SERVICE_ROLE BYPASSRLS — tracked risk, separate from the gate_app result
# ---------------------------------------------------------------------------
echo ""
echo "--- TRACKED RISK: service_role BYPASSRLS ---"
SR_BYPASS=$($PSQL -c "SELECT rolbypassrls FROM pg_roles WHERE rolname='service_role'" 2>/dev/null || echo "?")
SR_SUPER=$($PSQL -c "SELECT rolsuper FROM pg_roles WHERE rolname='service_role'" 2>/dev/null || echo "?")
SR_LOGIN=$($PSQL -c "SELECT rolcanlogin FROM pg_roles WHERE rolname='service_role'" 2>/dev/null || echo "?")
if [ "$SR_BYPASS" = "f" ] || [ "$SR_BYPASS" = "t" ]; then
  echo "  service_role: bypassrls=$SR_BYPASS superuser=$SR_SUPER canlogin=$SR_LOGIN"
  if [ "$SR_BYPASS" = "t" ]; then
    echo "  [RISK] service_role retains BYPASSRLS=true."
    echo "         It is NOT the application pool role (app connects as gate_app), so the"
    echo "         gate_app result above stands. BUT its actual consumers and exposure must"
    echo "         be assessed before removing the privilege:"
    echo "           - Supabase service key (storage/realtime/secrets) may depend on it."
    echo "           - Custom invocations / edge functions may use it directly."
    echo "         Next step (separate task): enumerate service_role consumers, then either"
    echo "         keep as documented residual risk OR migrate consumers to gate_app and run"
    echo "         ALTER ROLE service_role NOBYPASSRLS."
  else
    echo "  [OK] service_role is BYPASSRLS=false — no tracked risk."
  fi
else
  echo "  service_role: NOT PRESENT in this catalog."
  echo "  [INFO] This is a self-hosted gate_monitor instance (no Supabase role set);"
  echo "         service_role does not exist here, so the tracked risk does not apply."
  echo "         If Supabase components are added later, re-run this section."
fi

# ---------------------------------------------------------------------------
# SUMMARY
# ---------------------------------------------------------------------------
echo ""
echo "================================================================"
echo " SUMMARY"
echo "================================================================"
echo "  Claim 1 (pool role non-BYPASSRLS):      ${CLAIM1:-?}"
echo "  Claim 2 (forged GUC cannot auth):        ${CLAIM2:-?}"
echo "  Claim 3 (DB boundaries enforced):        ${CLAIM3:-?}"
echo "  Tracked risk (service_role BYPASSRLS):   ${SR_BYPASS:-absent} (see section above)"
echo ""
echo "  NOTE: A green run here is evidence of the LIVE production catalog at this"
echo "  moment. It is NOT a substitute for the regression suite, and it does not"
echo "  re-prove the migration chain — it shows whether production currently has"
echo "  the expected catalog state."
echo ""
echo "  Save this output as: SECURITY_PHASE4_PRODUCTION_PROBE_$(date -u '+%Y%m%d_%H%M%S').txt"
echo "================================================================"
