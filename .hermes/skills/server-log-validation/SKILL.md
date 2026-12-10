---
name: server-log-validation
description: Use when validating server log structures.
version: 1.0.0
author: Hermes Agent
platforms: [linux, macos, windows]
---

# Server Log Validation & Integrity

Procedures and structural guidelines for checking server logs, validating disk-based backups, and diagnosing invalid or crashed server logs.

## Quick Procedures

1. **Verify Log Storage Locations**: Place server logs in accessible directories (e.g., `~/logs`, `~/.hermes/cache/scratch/logs`) to avoid macOS TCC restrictions on `/Desktop` or restricted paths.
2. **Inspect Structured Logs**: Ensure logs follow standard chronological JSON or structured text formats, containing startup events, database connectivity checks, and explicit module initializations.
3. **Diagnose Failures**:
   - Check for missing imports (`ImportError`), database tenant errors (`asyncpg.exceptions.InternalServerError`), or unhandled exceptions.
   - Cross-reference with run-tracking logs (`RUNS.jsonl` or `errors.jsonl`) to verify backup integrity, free disk space, and checksums.
