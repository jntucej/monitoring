#!/usr/bin/env bash
# SEC-ISO-1: Establish the isolated security-test environment.
#
#   container : seciso_postgres (supabase/postgres:17.6.1.136)
#   database  : seciso
#   port      : 127.0.0.1:5434
#   creds     : postgres / supabase_admin both = local throwaway password
#               gate_app = local password only, NO production credentials
#   topology  : schema + roles + extensions mirrored from gate_monitor
#               ALL production data rows replaced by synthetic test data
#   guard     : every migration run asserts current_database()='seciso'
#
# No production connection strings, no shared volumes, no external side
# effects. The isolated DB is structurally incapable of reaching production.
set -euo pipefail

DB=seciso
PORT=5434
cd /opt/monitoring/compose

if [ -f /tmp/seciso_env.done ]; then
  source /tmp/seciso_env.done
  PGPASSWORD="$PGPASS" pg_isready -h 127.0.0.1 -p "$PORT" -U postgres -q \
    && { echo "[seciso] already established; reusing."; exit 0; }
fi

PGPASS="seciso_local_$(head -c8 /dev/urandom | od -An -tx1 | tr -d ' \n' | cut -c1-12)"
echo "$PGPASS" > /tmp/seciso_pgpass; chmod 600 /tmp/seciso_pgpass

echo "[seciso] starting isolated container"
docker rm -f seciso_postgres 2>/dev/null || true
docker volume rm seciso_pgdata 2>/dev/null || true
docker run -d --name seciso_postgres -p 127.0.0.1:${PORT}:5432 \
  -e POSTGRES_PASSWORD="$PGPASS" -e POSTGRES_DB="$DB" \
  -v seciso_pgdata:/var/lib/postgresql/data \
  supabase/postgres:17.6.1.136

for i in $(seq 1 60); do
  PGPASSWORD="$PGPASS" pg_isready -h 127.0.0.1 -p ${PORT} -U postgres -q 2>/dev/null && break
  sleep 1
done
PGPASSWORD="$PGPASS" pg_isready -h 127.0.0.1 -p ${PORT} -U postgres || {
  echo "[seciso] BLOCKED: container did not become ready"; exit 1; }

echo "[seciso] creating role topology + schema structure from gate_monitor"
SA() { PGPASSWORD="$PGPASS" psql -h 127.0.0.1 -p ${PORT} -U supabase_admin -d "$DB" -q -c "$1"; }
PG() { PGPASSWORD="$PGPASS" psql -h 127.0.0.1 -p ${PORT} -U postgres -d "$DB" -q -c "$1"; }

SA "DO \$\$ BEGIN
     IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='gate_app') THEN
       CREATE ROLE gate_app LOGIN PASSWORD 'seciso_gate_app_local';
     ELSE
       ALTER ROLE gate_app LOGIN PASSWORD 'seciso_gate_app_local';
     END IF;
     ALTER ROLE gate_app NOSUPERUSER NOCREATEDB NOREPLICATION;
   END \$\$;
   GRANT ALL ON DATABASE ${DB} TO gate_app;
   GRANT USAGE, CREATE ON SCHEMA public TO gate_app;
   GRANT USAGE ON SCHEMA auth, extensions, storage TO gate_app;"

# schema structure + policies (no data rows)
docker exec gate_postgres pg_dump -U postgres -d gate_monitor \
  --schema-only --no-owner --no-privileges > /tmp/seciso_schema2.sql
PGPASSWORD="$PGPASS" psql -h 127.0.0.1 -p ${PORT} -U supabase_admin -d "$DB" \
  -v ON_ERROR_STOP=0 -q -f /tmp/seciso_schema2.sql > /tmp/seciso_schema2.log 2>&1
echo "[seciso] schema apply errors: $(grep -cE '^psql:.*ERROR' /tmp/seciso_schema2.log || true)"

SA "GRANT USAGE ON SCHEMA public TO gate_app;"
PG "GRANT ALL ON SCHEMA public TO gate_app;"

PG "CREATE EXTENSION IF NOT EXISTS pgaudit;"
PG "CREATE EXTENSION IF NOT EXISTS pgcrypto;"
SA "CREATE EXTENSION pgsodium;"

# synthetic test data: one row per table the test suite needs
SA "
INSERT INTO public.users(id, unique_id, handle, name, email, role, status,
                          password_hash, created_at, updated_at, session_version)
VALUES
  ('11111111-1111-4111-8111-111111111111','TEST-ADMIN','admin','Test Admin','admin@test.local','admin','ACTIVE','bcrypt_hash_test',now(),now(),1),
  ('22222222-2222-4222-8222-222222222222','TEST-FAC','fac','Test Faculty','fac@test.local','faculty','ACTIVE','bcrypt_hash_test',now(),now(),1),
  ('33333333-3333-4333-8333-333333333333','TEST-STU1','stu1','Test Student 1','stu1@test.local','student','ACTIVE','bcrypt_hash_test',now(),now(),1),
  ('44444444-4444-4444-8444-444444444444','TEST-STU2','stu2','Test Student 2','stu2@test.local','student','ACTIVE','bcrypt_hash_test',now(),now(),1)
ON CONFLICT DO NOTHING;
INSERT INTO public.locations(id, name, location_type, is_active, created_at, updated_at)
VALUES ('55555555-5555-4555-8555-555555555555','Main Gate','gate',true,now(),now())
ON CONFLICT DO NOTHING;
INSERT INTO public.system_settings(setting_key, setting_value, namespace, created_at, updated_at)
VALUES ('feature_flags','{}','feature_flags',now(),now())
ON CONFLICT DO NOTHING;"

# guard: the DB we are about to run migrations on MUST be the isolated one
DBNAME=$(PG "SELECT current_database();")
[ "$DBNAME" = "$DB" ] || { echo "[seciso] BLOCKED: current_database()=$DBNAME != $DB"; exit 1; }

{
  echo "DB=$DB"
  echo "PORT=$PORT"
  echo "PGPASS=$PGPASS"
} > /tmp/seciso_env.done
echo "[seciso] READY  db=$DB port=$PORT  ext: $(SA 'SELECT string_agg(extname, '''','') FROM pg_extension;')"
