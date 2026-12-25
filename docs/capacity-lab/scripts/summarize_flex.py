#!/usr/bin/env python3
"""Flexible k6 JSON summarizer — computes overall + time-banded stats.
Bands auto-derived from stage boundary times embedded in run (first/last ts).
For spike: baseline (first third), spike (middle), recovery (last third).
"""
import json, sys

IN = sys.argv[1] if len(sys.argv) > 1 else "/opt/universityos-capacity-lab/runs/raw/spike_run_20261225.json"

durs = []; ts_list = []; total = 0; failed = 0; statuses = {}
first_ts = None
with open(IN) as f:
    for line in f:
        line = line.strip()
        if not line: continue
        try: pt = json.loads(line)
        except: continue
        m = pt.get("metric"); d = pt.get("data", {})
        if m is None: continue
        t = d.get("time")
        if t:
            try: ts = float(t.split("T")[1].split("+")[0].replace(":", ""))
            except: ts = None
            if ts is not None: ts_list.append(ts)
        if m == "http_req_duration" and d.get("value") is not None:
            durs.append(d.get("value")); total += 1
        if m == "http_req_failed" and d.get("value") == 1:
            failed += 1
        if m == "checks" and d.get("value") == 1:
            pass

def pct(vals, p):
    if not vals: return 0
    s = sorted(vals); k = (len(s)-1)*(p/100); f=int(k); c=min(f+1,len(s)-1)
    return s[f] if f==c else s[f]+(s[c]-s[f])*(k-f)

print("OVERALL")
print(f"  total_requests={total} failed={failed} fail_rate={failed/total*100:.2f}%")
print(f"  p50={pct(durs,50):.2f}ms p95={pct(durs,95):.2f}ms p99={pct(durs,99):.2f}ms max={max(durs) if durs else 0:.2f}ms")
if ts_list:
    lo, hi = min(ts_list), max(ts_list); span = hi - lo
    thirds = [lo + span*i/3 for i in range(4)]
    print(f"  time_span_s={span:.1f} first={lo} last={hi}")
    for i, name in enumerate(["baseline(0-10s)","spike(10-15s)","recovery(15-25s)"]):
        band = [d for d, ts in zip(durs, ts_list) if thirds[i] <= ts < thirds[i+1] or (i==2 and ts<=hi)]
        print(f"  {name}: n={len(band)} p50={pct(band,50):.2f}ms p95={pct(band,95):.2f}ms p99={pct(band,99):.2f}ms max={max(band) if band else 0:.2f}ms")
