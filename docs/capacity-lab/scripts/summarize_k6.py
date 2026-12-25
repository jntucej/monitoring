#!/usr/bin/env python3
"""Summarize k6 JSON stream into per-stage CSV/JSON for capacity lab."""
import json, sys, statistics
from datetime import datetime, timezone, timedelta

IN = sys.argv[1] if len(sys.argv) > 1 else "/opt/universityos-capacity-lab/runs/raw/mixed_run_20261225.json"
START = None  # auto-detect from first point
STAGE_DURATION = 30  # seconds
TARGETS = [5, 10, 25, 50, 75, 100]

durations = {}   # stage_index -> list of ms
errors = {}      # stage_index -> count
total_reqs = {}  # stage_index -> count
first_ts = None

def stage_of(ts):
    if first_ts is None: return 0
    delta = (ts - first_ts).total_seconds()
    if delta < 0: return 0
    return min(int(delta // STAGE_DURATION), len(TARGETS) - 1)

with open(IN) as f:
    for line in f:
        line = line.strip()
        if not line: continue
        try:
            pt = json.loads(line)
        except Exception:
            continue
        m = pt.get("metric"); d = pt.get("data", {})
        if m is None: continue
        t = d.get("time")
        if not t: continue
        try:
            ts = datetime.fromisoformat(t)
        except Exception:
            continue
        if first_ts is None:
            first_ts = ts
        si = stage_of(ts)
        if m == "http_req_duration":
            durations.setdefault(si, []).append(d.get("value", 0))  # already ms
            total_reqs[si] = total_reqs.get(si, 0) + 1
        elif m == "http_req_failed":
            if d.get("value") == 1:
                errors[si] = errors.get(si, 0) + 1

def pct(vals, p):
    if not vals: return 0
    s = sorted(vals)
    k = (len(s) - 1) * (p / 100)
    f = int(k); c = min(f + 1, len(s) - 1)
    if f == c: return s[f]
    return s[f] + (s[c] - s[f]) * (k - f)

print("stage,vus,requests,errors,error_rate,p50_ms,p95_ms,p99_ms,max_ms,rps")
for si, target in enumerate(TARGETS):
    vals = durations.get(si, [])
    n = len(vals)
    errs = errors.get(si, 0)
    rps = n / STAGE_DURATION if n else 0
    print(f"{si+1},{target},{n},{errs},{errs/n*100 if n else 0:.3f},"
          f"{pct(vals,50):.2f},{pct(vals,95):.2f},{pct(vals,99):.2f},{max(vals) if vals else 0:.2f},{rps:.2f}")
