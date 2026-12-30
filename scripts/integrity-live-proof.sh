#!/usr/bin/env bash
# Live end-to-end proof of the integrity closed loop (run AFTER web+worker
# are deployed with the new images).
#
# Flow (per spec):
#   1. Direct-DB inject a bare student (psql) → trigger enqueues
#      INTEGRITY_CHECK_REQUIRED → worker consumer runs scoped reconcile →
#      OPEN issue lands in integrity_issues with detected_source=DB_TRIGGER.
#   2. Verify the issue is routed (owner_role/owner_scope) and visible in the
#      role-scoped inbox.
#   3. Wire it: POST /api/integrity/issues/[id]/wire {class-enrollment} →
#      detector re-runs clean → issue RESOLVED, Uncategorized cleared.
#   4. CLEANUP: remove the synthetic student + its artifacts (no prod pollution).
set -uo pipefail
DB="docker exec gate_postgres psql -U postgres -d gate_monitor"
BASE="http://127.0.0.1:80"
U1="00000000-0000-0000-0000-0000000000aa"   # synthetic user id (stable, ours)
U2="00000000-0000-0000-0000-0000000000bb"   # synthetic class id (must exist)

echo "### 0. Admin token (for wire cleanup if needed)"
ADMIN=$(curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
  -d '{"login":"ADMIN","password":"ADMIN@123"}' | python3 -c "import json,sys;print(json.load(sys.stdin).get('data',{}).get('token',''))" 2>/dev/null)
[ -n "$ADMIN" ] || echo "admin login failed (stale password?) — will use sysadmin"
HOD=$(curl -s -X POST "$BASE/api/auth/login" -H 'Content-Type: application/json' \
  -d '{"login":"HOD","password":"Hod@123"}' | python3 -c "import json,sys;print(json.load(sys.stdin).get('data',{}).get('token',''))" 2>/dev/null)

echo "### 1. Direct-DB inject a bare student (no student_details, no dept)"
$DB -c "INSERT INTO users (id, name, role, unique_id, status)
        VALUES ('$U1', 'Integrity Loop Probe', 'student', 'LOOP-PROBE-1', 'ACTIVE')
        ON CONFLICT (id) DO NOTHING"
echo "outbox row (should appear within ~1s of the trigger):"
sleep 3
$DB -At -c "select event_type, status, payload->>'entityId' from domain_outbox
            where event_type='INTEGRITY_CHECK_REQUIRED'
              and (payload->>'entityId')='$U1' order by created_at desc limit 3"

echo "### 2. Worker consumer → scoped reconcile → OPEN issue in ledger"
sleep 45   # consumer tick (30s debounce)
ISSUE=$($DB -At -c "select id from integrity_issues
         where entity_id='$U1'::uuid and status in ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')
         order by first_detected_at desc limit 1")
echo "issue_id=$ISSUE"
$DB -At -c "select rule, status, detected_source, owner_role, owner_scope
           from integrity_issues where id='$ISSUE'" 2>/dev/null

echo "### 3. HOD-scoped inbox must list it"
curl -s "$BASE/api/integrity/inbox?status=open" -H "Authorization: Bearer $HOD" | \
  python3 -c "import json,sys; d=json.load(sys.stdin); hits=[i for i in d['data']['issues'] if i['entity_id']=='$U1']; print('inbox-hit:', len(hits)>0, [ (h['rule'],h['detected_source']) for h in hits ])"

echo "### 4. Wire it (admin) → detector clean → RESOLVED"
CLASS=$($DB -At -c "select id::text from classes limit 1")
curl -s -X POST "$BASE/api/integrity/issues/$ISSUE/wire" \
  -H "Authorization: Bearer $ADMIN" -H 'Content-Type: application/json' \
  -d "{\"target\":{\"kind\":\"class-enrollment\",\"classId\":\"$CLASS\"}}" | head -c 400; echo
sleep 2
$DB -At -c "select status, resolved_at is not null from integrity_issues where id='$ISSUE'"

echo "### 5. CLEANUP synthetic probe (leave prod as found)"
$DB -c "delete from integrity_issues where entity_id='$U1'::uuid"
$DB -c "delete from student_details where user_id='$U1'::uuid"
$DB -c "delete from users where id='$U1'::uuid"
echo "cleanup done — verify:"
$DB -At -c "select count(*) from users where id='$U1'::uuid" | xargs echo "probe user rows (expect 0):"
