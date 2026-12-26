# BLOCKERS

| ID | Blocker | Impact | Mitigation / Status |
|---|---|---|---|
| BLK-001 | `rustc`/`cargo` not installed | Blocked Phase 1 | RESOLVED — installed rustc/cargo 1.85.1 via apt (2026-11-28) |
| BLK-002 | JNTUHCEJ official regulations/API credentials not provided | Cannot fabricate real records or connect to live ERP | Using clearly-marked SYNTHETIC fixtures; live connector is a documented milestone |
| BLK-003 | No live isolated Postgres/Redis for UniversityOS yet | In-memory reference stores used for now | Postgres-backed stores are the next completion milestone; no Gate Monitor data touched |
