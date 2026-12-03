# AUTOPILOT + UniversityOS Master State

## Frozen decisions
- Rust/Tokio central runtime
- Axum API
- Local-only llama.cpp inference
- Model deployment: Debian
- Worker deployment: Debian
- Runtime persistence: PostgreSQL
- Maximum mission context: 16384 tokens
- One active reasoning model
- One active reasoning mission initially
- Three parallel tool operations maximum
- Three active workers maximum
- Maximum three automatic repair attempts
- Policy-bounded autonomy
- Autonomous quality harness

## Protected systems
- Existing Gate Monitor
- Existing Gate Monitor database
- Existing Gate Monitor credentials
- Existing Gate Monitor deployment configuration

No restart, rebuild, migration, resource reduction or configuration change to Gate Monitor without explicit authorization.

## Current implementation phase
U001 — Architecture Contracts + Protected Host Baseline
