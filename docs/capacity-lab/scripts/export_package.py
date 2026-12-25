#!/usr/bin/env python3
"""Build verified export ZIP + SHA-256 manifest for a capacity lab run."""
import zipfile, os, hashlib, json, sys
from datetime import datetime, timezone

LAB = "/opt/universityos-capacity-lab"
RUN_ID = sys.argv[1] if len(sys.argv) > 1 else "2026-12-25_001"
OUT_DIR = f"{LAB}/runs/exports"
os.makedirs(OUT_DIR, exist_ok=True)

# Collect artifacts for this run
artifacts = [
    f"{LAB}/inventory/INFRASTRUCTURE.md",
    f"{LAB}/inventory/WORKLOAD_DESIGN.md",
    f"{LAB}/baselines/baseline_v2.csv",
    f"{LAB}/scripts/collect_baseline.py",
    f"{LAB}/scripts/loadtest.js",
    f"{LAB}/scripts/spike_test.js",
    f"{LAB}/scripts/summarize_k6.py",
    f"{LAB}/scripts/summarize_flex.py",
    f"{LAB}/scripts/catalog.py",
    f"{LAB}/runs/raw/mixed_run_20261225b.json",
    f"{LAB}/runs/reports/mixed_summary.csv",
    f"{LAB}/runs/reports/k6_mixed_stdout.log",
    f"{LAB}/runs/catalog.sqlite3",
]
if RUN_ID == "2026-12-25_002":
    artifacts.append(f"{LAB}/runs/raw/spike_run_20261225.json")
    artifacts.append(f"{LAB}/runs/reports/k6_spike_stdout.log")

zip_path = f"{OUT_DIR}/universityos_capacity_{RUN_ID}.zip"
manifest = {"run_id": RUN_ID, "generated_at": datetime.now(timezone.utc).isoformat(), "artifacts": []}

with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
    for art in artifacts:
        if not os.path.exists(art):
            print("WARNING missing:", art); continue
        arcname = os.path.relpath(art, LAB)
        z.write(art, arcname)
        h = hashlib.sha256()
        with open(art, "rb") as f:
            for chunk in iter(lambda: f.read(8192), b""):
                h.update(chunk)
        manifest["artifacts"].append({
            "path": arcname, "size": os.path.getsize(art), "sha256": h.hexdigest()
        })

manifest_path = f"{OUT_DIR}/manifest_{RUN_ID}.json"
with open(manifest_path, "w") as f:
    json.dump(manifest, f, indent=2)

# ZIP checksum
zh = hashlib.sha256()
with open(zip_path, "rb") as f:
    for chunk in iter(lambda: f.read(8192), b""):
        zh.update(chunk)

print(f"ZIP: {zip_path} ({os.path.getsize(zip_path)} bytes) sha256={zh.hexdigest()}")
print(f"Manifest: {manifest_path} ({len(manifest['artifacts'])} artifacts)")
