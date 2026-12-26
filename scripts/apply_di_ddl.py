"""Run the generated DI DDL statement-by-statement (psql -f chokes on
multi-statement blocks that mix CREATE + embedded constraints)."""
import re
import subprocess
import sys
from pathlib import Path

MIG = Path(__file__).parent.parent / "database" / "migrations" / "20281226000001_universityos_document_intelligence.sql"
PGP = subprocess.run(
    ["bash", "-c", "grep '^POSTGRES_PASSWORD=' /root/monitoring/.env | cut -d= -f2"],
    capture_output=True, text=True,
).stdout.strip()

text = MIG.read_text()
# Split on top-level ';' that end a complete statement (naive but safe: our DDL
# has no ';' inside string literals or DO blocks).
stmts = [s.strip() for s in text.split(";") if s.strip() and not s.strip().startswith("--")]

def run(db: str, sql: str) -> tuple[int, str]:
    r = subprocess.run(
        ["psql", "-h", "127.0.0.1", "-U", "postgres", "-d", db, "-v", "ON_ERROR_STOP=1", "-c", sql],
        env={"PGPASSWORD": PGP, "PATH": "/usr/bin:/bin"},
        capture_output=True, text=True,
    )
    return r.returncode, (r.stdout + r.stderr).strip()

for db in ("cejos", "gate_monitor"):
    ok = 0
    errs = []
    for s in stmts:
        rc, out = run(db, s + ";")
        if rc == 0:
            ok += 1
        elif "already exists" in out or "does not exist" in out and "IF NOT EXISTS" in s:
            ok += 1
        else:
            errs.append(f"{s[:60]}... -> {out[:120]}")
    print(f"{db}: {ok}/{len(stmts)} ok, {len(errs)} errors")
    for e in errs[:5]:
        print("  ERR:", e)
