#!/usr/bin/env python3
"""UniversityOS Capacity Lab — baseline snapshot collector.
Captures host, container, PostgreSQL, Redis, and app metrics to CSV.
Safe: read-only, no DB writes, no destructive ops.
"""
import csv, os, socket, subprocess, sys, time
from datetime import datetime, timezone

OUT = sys.argv[1] if len(sys.argv) > 1 else "/opt/universityos-capacity-lab/baselines/baseline.csv"

# Read secrets from project .env at runtime (never hardcode in exports)
ENV_FILE = "/root/monitoring/.env"
_env = {}
if os.path.exists(ENV_FILE):
    for line in open(ENV_FILE):
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            _env[k.strip()] = v.strip()
PG_PASS = _env.get("POSTGRES_PASSWORD", "")
REDIS_PASS = _env.get("REDIS_PASSWORD", "")

def sh(cmd):
    try:
        return subprocess.check_output(cmd, shell=True, stderr=subprocess.STDOUT, text=True, timeout=10).strip()
    except Exception as e:
        return f"ERR:{e}"

def redis_cmd(c):
    s = socket.socket(); s.settimeout(3)
    try:
        s.connect(("127.0.0.1", 6379))
        s.send(f"AUTH {REDIS_PASS}\r\n".encode()); s.recv(100)
        s.send(f"{c}\r\n".encode()); time.sleep(0.3)
        return s.recv(4096).decode(errors="ignore")
    except Exception as e:
        return f"ERR:{e}"
    finally:
        s.close()

def redis_line(info, key):
    for line in info.splitlines():
        if line.startswith(f"{key}:"):
            return line.split(":", 1)[1]
    return ""

def pg_query(q):
    return sh(f"docker exec gate_postgres psql -U postgres -d gate_monitor -t -A -c \"{q}\"")

def app_get(path):
    return sh(f"curl -s -o /dev/null -w '%{{http_code}} %{{time_total}}' --max-time 5 http://localhost{path}")

rows = []
ts = datetime.now(timezone.utc).isoformat()

# --- Host ---
uptime = sh("uptime")
load = sh("cat /proc/loadavg")
mem = sh("free -m")
cpu_top = sh("top -bn1 | grep 'Cpu(s)'")

rows.append(("host", "uptime", uptime))
rows.append(("host", "loadavg", load))
rows.append(("host", "mem", mem))
rows.append(("host", "cpu", cpu_top))
rows.append(("host", "disk", sh("df -h /")))
rows.append(("host", "swap", sh("swapon --show")))

# --- Containers ---
rows.append(("container", "stats", sh("docker stats --no-stream --format 'table {{.Name}}\\t{{.CPUPerc}}\\t{{.MemUsage}}\\t{{.MemPerc}}\\t{{.NetIO}}'")))

# --- PostgreSQL ---
rows.append(("postgres", "version", pg_query("SELECT version();")))
rows.append(("postgres", "max_connections", pg_query("SHOW max_connections;")))
rows.append(("postgres", "activity", pg_query("SELECT count(*) AS total, count(*) FILTER (WHERE state='active') AS active FROM pg_stat_activity;")))
rows.append(("postgres", "cache_hit", pg_query("SELECT sum(heap_blks_read) AS read, sum(heap_blks_hit) AS hit FROM pg_statio_user_tables;")))

# --- Redis ---
rinfo = redis_cmd("INFO memory")
rclients = redis_cmd("INFO clients")
rserver = redis_cmd("INFO server")
rows.append(("redis", "used_memory_human", redis_line(rinfo, "used_memory_human")))
rows.append(("redis", "maxmemory_human", redis_line(rinfo, "maxmemory_human")))
rows.append(("redis", "connected_clients", redis_line(rclients, "connected_clients")))
rows.append(("redis", "maxclients", redis_line(rclients, "maxclients")))
rows.append(("redis", "version", redis_line(rserver, "redis_version")))

# --- App ---
rows.append(("app", "health", app_get("/api/health")))
rows.append(("app", "status", app_get("/api/status")))
rows.append(("app", "root", app_get("/")))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["ts_utc", "component", "metric", "value"])
    for comp, metric, value in rows:
        w.writerow([ts, comp, metric, value])

print(f"Baseline snapshot written to {OUT} ({len(rows)} metrics)")
