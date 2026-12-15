#!/usr/bin/env bash
set -euo pipefail
# Local-only E2E env. Reads secrets in-process via python (no shell-source of .env:
# values like "JNTUCEJ Gate Monitor" and "Gate: ..." break `source`). Never echoes.
python3 - <<'PY'
import re
def load(p):
    out={}
    for line in open(p,encoding="utf-8",errors="ignore"):
        line=line.strip()
        if not line or line.startswith("#") or "=" not in line: continue
        k,v=line.split("=",1); out[k.strip()]=v.strip()
    return out
root=load("/root/monitoring/.env"); opt=load("/opt/monitoring/compose/.env")
import os
for k,v in root.items(): os.environ.setdefault(k,v)
os.environ["KEYCLOAK_CLIENT_SECRET"]=opt.get("KEYCLOAK_CLIENT_SECRET","")
os.environ["AUTH_MODE"]="live"
os.environ["KEYCLOAK_ISSUER"]="http://127.0.0.1:8081/realms/college"
os.environ["KEYCLOAK_CLIENT_ID"]="college-monitoring"
os.environ["NEXT_PUBLIC_APP_URL"]="http://127.0.0.1:3000"
os.environ["PUBLIC_BASE_URL"]="http://127.0.0.1:3000"
os.environ["DATABASE_URL"]=f"postgresql://postgres:{root.get('POSTGRES_PASSWORD','')}@127.0.0.1:5432/gate_monitor"
os.execvp("node_modules/.bin/next",["next","start","-p","3000"])
PY
