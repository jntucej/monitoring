#!/usr/bin/env bash
# Cross-verify Node<->pgsodium Ed25519 on the isolated DB.
set -uo pipefail
cd /opt/monitoring/compose/security/sec-tests
KJSON=.ed25519-keys.json
SEED1=$(python3 -c "import json;print(json.load(open('$KJSON'))['k1_seed_hex'])")
P() { PGPASSWORD="$(cat /tmp/seciso_pgpass)" psql -h 127.0.0.1 -p 5434 -U supabase_admin -d seciso -Atc "$1" 2>&1; }

# 1) Node sign 'hello' (32B seed pkcs8) -> pgsodium verify against auth_keys.pub
NSIG=$(node -e "
const crypto=require('crypto'),fs=require('fs');
const k=JSON.parse(fs.readFileSync('$KJSON','utf8'));
const pkcs8=Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),Buffer.from(k.k1_sk_hex.slice(0,64),'hex')]);
const key=crypto.createPrivateKey({key:pkcs8,format:'der',type:'pkcs8'});
process.stdout.write(crypto.sign(null,Buffer.from('hello'),key).toString('hex'));
")
P "SELECT pgsodium.crypto_sign_verify_detached(decode('$NSIG','hex'), 'hello'::bytea, pub) AS node_sign_db_verify FROM auth_keys WHERE kid='k1';"

# 2) pgsodium sign 'hello' (seed-derived keypair) -> Node verify
DBSIG=$(P "
DO \$\$
DECLARE kp pgsodium.crypto_sign_keypair;
BEGIN
  kp := pgsodium.crypto_sign_seed_new_keypair(decode('$SEED1','hex'));
  RAISE NOTICE 'DBSIG=%', encode(pgsodium.crypto_sign_detached('hello'::bytea, kp.secret),'hex');
END \$\$;" | grep -oE 'DBSIG=[0-9a-f]+' | cut -d= -f2)
P "SELECT pgsodium.crypto_sign_verify_detached(decode('$DBSIG','hex'), 'hello'::bytea, pub) AS db_sign_db_verify FROM auth_keys WHERE kid='k1';"
node -e "
const crypto=require('crypto'),fs=require('fs');
const k=JSON.parse(fs.readFileSync('$KJSON','utf8'));
const spki=Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from(k.k1_pk_hex,'hex')]);
const pub=crypto.createPublicKey({key:spki,format:'der',type:'spki'});
const sig=Buffer.from('$DBSIG','hex');
console.log('db_sign_node_verify:', crypto.verify(null,Buffer.from('hello'),pub,sig));
"

# 3) gate_verify_auth end-to-end: build token signing the CANONICAL input
#    (decoded header-json || '.' || decoded payload-json — what the verifier computes)
node -e "
const crypto=require('crypto'),fs=require('fs');
const k=JSON.parse(fs.readFileSync('$KJSON','utf8'));
const pkcs8=Buffer.concat([Buffer.from('302e020100300506032b657004220420','hex'),Buffer.from(k.k1_sk_hex.slice(0,64),'hex')]);
const key=crypto.createPrivateKey({key:pkcs8,format:'der',type:'pkcs8'});
const b64u=s=>Buffer.from(s).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const header=JSON.stringify({alg:'EdDSA',kid:'k1'});
const now=Math.floor(Date.now()/1000);
const payload=JSON.stringify({iss:'gate-monitor',aud:'gate-db',sub:'11111111-1111-4111-8111-111111111111',role:'admin',scope:'test',jti:'jti-ct',iat:now,exp:now+600});
// The verifier's canonical input: b64url-decoded header bytes || '.' || b64url-decoded payload bytes
// b64url-decode(b64u(header)) === header's utf8 bytes. So sign header.utf8 || '.' || payload.utf8
const msg=Buffer.concat([Buffer.from(header,'utf8'),Buffer.from('.'),Buffer.from(payload,'utf8')]);
const sig=crypto.sign(null,msg,key);
const token=Buffer.from(b64u(header)+'.'+b64u(payload)+'.'+b64u(sig.toString('base64')),'utf8');
fs.writeFileSync('/tmp/tok_canon.txt',token.toString('hex'));
"
P "SELECT gate_verify_auth(decode('$(cat /tmp/tok_canon.txt)','hex')) AS canon_verify;"
P "SELECT count(*) AS revoked_rows FROM auth_revoked;"
