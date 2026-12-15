#!/usr/bin/env bash
# Rotate the Google upstream credential INSIDE Keycloak (Architecture B).
#
# Owner-only step. The new secret is read from the protected server .env
# (/opt/monitoring/compose/.env, GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)
# or from the interactive prompt below. It is NEVER accepted as a CLI
# argument (would land in shell history / process listings), never
# printed, never committed.
#
# Prereq (owner, Google Cloud Console): create a NEW client secret for
# the OAuth client whose ID is in GOOGLE_CLIENT_ID, then put the new
# secret into /opt/monitoring/compose/.env server-side (chmod 600 dir),
# and delete/revoke the secret that was pasted in chat.
#
# What this does:
#   1. Reads GOOGLE_CLIENT_ID/SECRET from the protected .env (or prompts).
#   2. PUTs them into Keycloak realm "college", IdP "google" via Admin API.
#   3. Re-reads the IdP and prints ONLY masked confirmation
#      (enabled, trustEmail, clientIdConfigured, secretConfigured).
# Idempotent: safe to re-run. Does not touch AUTH_MODE or sso_providers.
set -euo pipefail

ENV_FILE="${KC_ENV_FILE:-/opt/monitoring/compose/.env}"
REALM="${KEYCLOAK_REALM:-college}"

if [[ ! -r "$ENV_FILE" ]]; then
  echo "protected env not readable: $ENV_FILE" >&2; exit 2
fi

# Safe .env load: values like "JNTUCEJ Gate Monitor" and "Gate: ..." break
# shell `source`, so parse KEY=VALUE lines instead (no execution).
while IFS='=' read -r _k _v; do
  [[ -z "$_k" || "$_k" == \#* ]] && continue
  case "$_k" in (*[!A-Za-z0-9_]*) continue;; esac
  printf -v "$_k" '%s' "$_v"; export "$_k"
done < "$ENV_FILE" 

if [[ -z "${GOOGLE_CLIENT_ID:-}" ]]; then
  read -rsp "Google OAuth client ID: " GOOGLE_CLIENT_ID; echo
fi
if [[ -z "${GOOGLE_CLIENT_SECRET:-}" || "${GOOGLE_CLIENT_SECRET}" == "REPLACE_ME" ]]; then
  read -rsp "New Google client secret (input hidden): " GOOGLE_CLIENT_SECRET; echo
fi
if [[ -z "${KEYCLOAK_ADMIN_PASSWORD:-}" ]]; then
  echo "KEYCLOAK_ADMIN_PASSWORD missing in $ENV_FILE" >&2; exit 2
fi

KC_BASE="${KC_BASE:-http://127.0.0.1:8081}"

TOKEN=$(curl -s -X POST "$KC_BASE/realms/master/protocol/openid-connect/token" \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d grant_type=password -d client_id=admin-cli -d username=admin \
  --data-urlencode "password=${KEYCLOAK_ADMIN_PASSWORD}" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("access_token",""))')
[[ -n "$TOKEN" ]] || { echo "KC admin token failed" >&2; exit 1; }

IDP_JSON=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "$KC_BASE/admin/realms/$REALM/identity-provider/instances/google")

UPDATED=$(printf '%s' "$IDP_JSON" | GOOGLE_CLIENT_ID="$GOOGLE_CLIENT_ID" GOOGLE_CLIENT_SECRET="$GOOGLE_CLIENT_SECRET" python3 -c '
import json, os, sys
d = json.load(sys.stdin)
d.setdefault("config", {})
d["config"]["clientId"] = os.environ["GOOGLE_CLIENT_ID"]
d["config"]["clientSecret"] = os.environ["GOOGLE_CLIENT_SECRET"]
d["config"].setdefault("defaultScope", "openid email profile")
d["enabled"] = True
d["trustEmail"] = True
print(json.dumps(d))
')

curl -s -o /dev/null -w '%{http_code}' -X PUT \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "$UPDATED" "$KC_BASE/admin/realms/$REALM/identity-provider/instances/google" \
  | grep -qE '^(200|204)$' || { echo "IdP update failed" >&2; exit 1; }

# Masked verification read-back (secret is returned masked by KC as **********).
curl -s -H "Authorization: Bearer $TOKEN" \
  "$KC_BASE/admin/realms/$REALM/identity-provider/instances/google" | python3 -c '
import json, sys
d = json.load(sys.stdin)
cfg = d.get("config", {})
print(json.dumps({
  "alias": d.get("alias"), "enabled": d.get("enabled"),
  "trustEmail": d.get("trustEmail"),
  "clientIdConfigured": bool(cfg.get("clientId")),
  "secretConfigured": bool(cfg.get("clientSecret")),
  "defaultScope": cfg.get("defaultScope"),
}, indent=1))
'
echo "Google IdP credential updated in realm $REALM. Nothing was printed/committed."
