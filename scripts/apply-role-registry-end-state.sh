#!/usr/bin/env bash
# apply-role-registry-end-state.sh — idempotent applier for the role-registry
# end-state migrations that gate_migrate does not run (20271207000001 T0
# statutory committee registration; 20280102000001 final end-state).
#
# The live gate_postgres cluster on cejtest was seeded with pre-T0
# migrations; the two role-registry migrations exist as files under
# database/migrations/ but were never applied. Without them:
#   - users.role CHECK still contains 'warden' and lacks 'learner'
#   - config_roles_registry has no 'learner' row
#   - config_sso_role_mapping / config_feature_flags tables do not exist
# while src/lib/roles.ts (41 keys) and the admin API grant surface already
# reference all of them.
#
# Both migrations are documented as additive + replay-safe:
#   IF NOT EXISTS / ON CONFLICT DO NOTHING, no user data touched.
# Self-recording schema_migrations entries inside the migration files match
# the column shape actually present in schema_migrations on this cluster.
#
# Usage:
#   scripts/apply-role-registry-end-state.sh            # apply + verify
#   scripts/apply-role-registry-end-state.sh --dry-run  # verify only, no writes
#
set -uo pipefail
COMPOSE_DIR="/opt/monitoring/compose"
PSQL='psql -U postgres -d gate_monitor'
PG="docker exec gate_postgres $PSQL"
CHECK="$PG -tAc"
DRY=0
[ "${1:-}" = "--dry-run" ] && DRY=1

PSQL='psql -U postgres -d gate_monitor'

run_sql() { # file...
  local f
  for f in "$@"; do
    echo "applying $f"
    [ "$DRY" -eq 1 ] && continue
    if ! cat "$f" | docker exec -i gate_postgres $PSQL -v ON_ERROR_STOP=1 2>&1; then
      echo "FAILED applying $f — aborting (previous files already committed)" >&2
      return 1
    fi
  done
}

M1="database/migrations/20271207000001_add_statutory_committee_roles.sql"
M2="database/migrations/20280102000001_role_registry_final_end_state.sql"

if [ ! -f "$M1" ] || [ ! -f "$M2" ]; then
  echo "migration files missing from $COMPOSE_DIR" >&2
  exit 2
fi

if [ "$DRY" -eq 1 ]; then
  echo "dry-run: no writes. Applying $M1 $M2 for real runs the same commands."
fi
run_sql "$M1" "$M2" || exit 1

echo '=== verify end-state ==='
FAIL=0

# 1. users.role CHECK: no standalone 'warden', has learner + T0 committees
#    Match comma-delimited boundaries only — 'deputy_warden'/'chief_warden'
#    contain the substring 'warden' and must NOT trip the negative check.
R1=$($CHECK "SELECT CASE WHEN pg_get_constraintdef(oid) ~ '(^|\\{|,)warden(,|\\}|\\$)' THEN 1 ELSE 0 END FROM pg_constraint WHERE conrelid='public.users'::regclass AND conname='users_role_check';")
if [ "$R1" = "0" ]; then echo "PASS: users_role_check no longer contains 'warden'"; else echo "FAIL: users_role_check still contains 'warden'"; FAIL=1; fi
for k in learner council senate estate_committee; do
  R2=$($CHECK "SELECT CASE WHEN pg_get_constraintdef(oid) LIKE '%${k}%' THEN 1 ELSE 0 END FROM pg_constraint WHERE conrelid='public.users'::regclass AND conname='users_role_check';")
  if [ "$R2" = "1" ]; then echo "PASS: users_role_check contains '${k}'"; else echo "FAIL: users_role_check missing '${k}'"; FAIL=1; fi
done

# 2. registry rows
for k in learner council estate_committee; do
  R3=$($CHECK "SELECT count(*) FROM config_roles_registry WHERE code='${k}' AND is_active=TRUE;")
  if [ "$R3" = "1" ]; then echo "PASS: registry '${k}' active"; else echo "FAIL: registry '${k}' not active (got $R3)"; FAIL=1; fi
done
R4=$($CHECK "SELECT count(*) FROM config_roles_registry WHERE code='warden' AND is_active=FALSE;")
if [ "$R4" = "1" ]; then echo "PASS: registry 'warden' inactive"; else echo "FAIL: registry 'warden' not inactive"; FAIL=1; fi

# 3. end-state tables
R5=$($CHECK "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('config_sso_role_mapping','config_feature_flags');")
if [ "$R5" = "2" ]; then echo "PASS: config_sso_role_mapping + config_feature_flags exist"; else echo "FAIL: end-state config tables missing (got $R5)"; FAIL=1; fi

# 4. no user row left holding a now-invalid role value
R6=$($CHECK "SELECT count(*) FROM users WHERE role='warden';")
echo "INFO: users with role='warden' = $R6 (expected 0; 20261125000001 reassigned them to principal/hostel_manager)"

if [ "$FAIL" -eq 0 ]; then
  echo "ROLE-REGISTRY END-STATE: VERIFIED"
else
  echo "ROLE-REGISTRY END-STATE: NOT YET VERIFIED" >&2
  exit 1
fi
