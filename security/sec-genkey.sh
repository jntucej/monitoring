#!/usr/bin/env bash
# SEC-ISO-KEY-1: generate throwaway Ed25519 keypairs in the ISOLATED db,
# register public halves under kid k1/k2, and save the private material
# to security/sec-tests/.ed25519-keys.json (chmod 600, isolated-env only).
# Nothing here touches production.
#
# pgsodium crypto_sign_keypair layout (verified live):
#   .public = 32-byte Ed25519 pk (hex length 64)
#   .secret = 64-byte sk        (hex length 128)
#   signing key for crypto_sign_detached        = secret (64B)
#   verification key for crypto_sign_verify_det = public (32B)
set -euo pipefail

DB=seciso; PORT=5434
PGPASS=$(cat /tmp/seciso_pgpass)
PSQL() { PGPASSWORD="$PGPASS" psql -h 127.0.0.1 -p $PORT -U supabase_admin -d $DB -Atc "$1" 2>&1; }

gen_one() {
  local kid="$1"
  local seed pair pk sk
  seed=$(PSQL "SELECT encode(pgsodium.crypto_sign_new_seed(),'hex');")
  pair=$(PSQL "SELECT encode((pgsodium.crypto_sign_seed_new_keypair(decode('$seed','hex'))).public,'hex') || '|' || encode((pgsodium.crypto_sign_seed_new_keypair(decode('$seed','hex'))).secret,'hex');")
  pk="${pair%%|*}"
  sk="${pair##*|}"
  [ ${#pk} -eq 64 ]  || { echo "BAD pk len=${#pk} for $kid"; exit 1; }
  [ ${#sk} -eq 128 ] || { echo "BAD sk len=${#sk} for $kid"; exit 1; }
  PSQL "DELETE FROM auth_keys WHERE kid='$kid';
        INSERT INTO auth_keys(kid,pub,active_from,active_until) VALUES ('$kid', decode('$pk','hex'), now(), NULL);" >/dev/null
  echo "$seed|$pk|$sk"
}

K1=$(gen_one k1)
K2=$(gen_one k2)
IFS='|' read -r SEED1 PK1 SK1 <<< "$K1"
IFS='|' read -r SEED2 PK2 SK2 <<< "$K2"

# Round-trip: sign with sk1, verify with pk1 (isolated db, no production).
SIG=$(PSQL "SELECT encode(pgsodium.crypto_sign_detached('test-message'::bytea, decode('$SK1','hex')),'hex');")
OK=$(PSQL "SELECT pgsodium.crypto_sign_verify_detached(decode('$SIG','hex'), 'test-message'::bytea, decode('$PK1','hex'));")
TAM=$(PSQL "SELECT pgsodium.crypto_sign_verify_detached(decode('$SIG','hex'), 'tampered'::bytea, decode('$PK1','hex'));")
[ "$OK" = "t" ] || { echo "ROUND-TRIP FAILED: valid sig rejected (got $OK)"; exit 1; }
[ "$TAM" = "f" ] || { echo "ROUND-TRIP FAILED: tampered msg accepted (got $TAM)"; exit 1; }

mkdir -p /opt/monitoring/compose/security/sec-tests
cat > /opt/monitoring/compose/security/sec-tests/.ed25519-keys.json <<EOF
{"k1_seed_hex":"$SEED1","k1_sk_hex":"$SK1","k1_pk_hex":"$PK1","k2_seed_hex":"$SEED2","k2_sk_hex":"$SK2","k2_pk_hex":"$PK2","note":"throwaway test keypair - isolated env only, never production"}
EOF
chmod 600 /opt/monitoring/compose/security/sec-tests/.ed25519-keys.json

PSQL "SELECT kid, length(pub), active_until IS NULL FROM auth_keys ORDER BY 1;"
echo "[sec-genkey] k1+k2 registered, round-trip OK (t/f as expected)"
