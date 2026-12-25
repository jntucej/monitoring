#!/usr/bin/env python3
"""UniversityOS Capacity Lab — SQLite historical catalog + run registration.
Read-only w.r.t. Gate Monitor. Separate DB from operational PostgreSQL.
"""
import sqlite3, os, json, sys, hashlib
from datetime import datetime, timezone

DB = "/opt/universityos-capacity-lab/runs/catalog.sqlite3"
SCHEMA = """
CREATE TABLE IF NOT EXISTS test_runs (
  run_id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  environment TEXT NOT NULL,
  git_commit TEXT,
  git_dirty INTEGER,
  test_tool TEXT NOT NULL,
  test_tool_version TEXT,
  scenario TEXT,
  test_config_path TEXT,
  virtual_users INTEGER,
  duration_s INTEGER,
  stage TEXT,
  test_status TEXT NOT NULL,
  stop_reason TEXT,
  operator TEXT,
  report_path TEXT,
  archive_path TEXT
);
CREATE TABLE IF NOT EXISTS test_stages (
  stage_id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES test_runs(run_id),
  virtual_users INTEGER,
  duration_s INTEGER,
  request_count INTEGER,
  rps REAL,
  p50_ms REAL,
  p95_ms REAL,
  p99_ms REAL,
  error_rate REAL,
  cpu_peak REAL,
  memory_peak REAL,
  stage_status TEXT,
  FOREIGN KEY(run_id) REFERENCES test_runs(run_id)
);
CREATE TABLE IF NOT EXISTS capacity_assessments (
  assessment_id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES test_runs(run_id),
  sustainable_users INTEGER,
  sustainable_rps REAL,
  sustainable_tps REAL,
  recommended_users INTEGER,
  confidence_level TEXT,
  limitations TEXT,
  created_at TEXT NOT NULL
);
"""
os.makedirs(os.path.dirname(DB), exist_ok=True)
conn = sqlite3.connect(DB)
conn.executescript(SCHEMA)
conn.commit()

def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            h.update(chunk)
    return h.hexdigest()

def register_run(run):
    conn.execute("""INSERT OR REPLACE INTO test_runs
      (run_id,started_at,completed_at,environment,git_commit,git_dirty,
       test_tool,test_tool_version,scenario,test_config_path,virtual_users,
       duration_s,stage,test_status,stop_reason,operator,report_path,archive_path)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
      (run["run_id"], run["started_at"], run.get("completed_at"),
       run["environment"], run.get("git_commit"), run.get("git_dirty",0),
       run["test_tool"], run.get("test_tool_version"), run["scenario"],
       run.get("test_config_path"), run.get("virtual_users"),
       run.get("duration_s"), run.get("stage"), run["test_status"],
       run.get("stop_reason"), run.get("operator"),
       run.get("report_path"), run.get("archive_path")))
    conn.commit()

def register_stage(run_id, stage):
    conn.execute("""INSERT INTO test_stages
      (run_id,virtual_users,duration_s,request_count,rps,p50_ms,p95_ms,p99_ms,
       error_rate,cpu_peak,memory_peak,stage_status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",
      (run_id, stage["virtual_users"], stage["duration_s"],
       stage["request_count"], stage["rps"], stage["p50_ms"], stage["p95_ms"],
       stage["p99_ms"], stage["error_rate"], stage.get("cpu_peak"),
       stage.get("memory_peak"), stage["stage_status"]))
    conn.commit()

def register_assessment(run_id, assessment):
    conn.execute("""INSERT INTO capacity_assessments
      (run_id,sustainable_users,sustainable_rps,sustainable_tps,
       recommended_users,confidence_level,limitations,created_at)
      VALUES (?,?,?,?,?,?,?,?)""",
      (run_id, assessment["sustainable_users"], assessment["sustainable_rps"],
       assessment["sustainable_tps"], assessment["recommended_users"],
       assessment["confidence_level"], assessment["limitations"],
       assessment["created_at"]))
    conn.commit()

if __name__ == "__main__":
    print("Catalog ready at", DB)
    print("Tables:", [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")])
