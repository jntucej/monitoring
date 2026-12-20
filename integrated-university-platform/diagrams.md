# Architecture & Diagrams (ASCII)

Rendered as text so they live in the repo without tooling. For richer render, convert to Mermaid
later in Stage 1.

## D1. Service dependency graph (target)

```
                    +--------------------------------------------+
   Operator          |                 CEJ OS (web)               |
   approves  ------->|  reads: health / agents / missions /        |
   + commands -->    |  approvals / audit  (oversight surface)     |
                    +-------------------+------------------------+
                                        |
              client-creds             v
                    +--------------------------------------------+
                    |        UniversityOS Control Plane           |
                    |  FastAPI /api/v1  (tasks, agents, approvals |
                    |  memory, events) + Integration Hub + RO     |
                    |  Gate connector + model-gateway + event bus |
                    |  (Rust memory engine + Rust policy engine)  |
                    +---+-----------+-----------+-----------+----+
                        |           |           |           |
        client-creds    |           |           |   model  |
                        v           v           v    (1x)   |
              +-----------+  +-----------+  +--------+ +-------+
              | Keycloak  |  | AUTOPILOT|  |Ollama  | |Sentinel|
              | (SSO)     |  |  (Rust,  |  |qwen2.5:| |(build)|
              |  :8081    |  |  :8401)  |  |3b      | | or   |
              +-----------+  +----+----+  +--------+ +--+--+
                                  |             (mem:2G,conc:1)|
                                  |                            |
        +-------------+-----------+----------------------------+
        |  Shared host / shared Postgres instance             |
        |  gate_monitor | autopilot_runtime | universityos    |
        |  (Gate/CampusOS)  (missions)       (tasks,audit,    |
        |   RO connector  |                 approvals,memory) |
        +-------------------------------------------------------+
```

## D2. Event flow

```
[Gate Monitor] --access.event (best-effort)-->  +------+  +------------------+
[Campus OS]    --student/academic.events  --->  |      |  |  Consumers        |
[Sentinel]     --security.incident/intel  --->  | bus | --> UniversityOS      |
[AUTOPILOT]    --autopilot.task.state     --->  |      |   policy eval        |
[Registry]     --service.health           --->  +--+--+  correlator          |
                                                  |    |  audit store         |
                                     outbox+DLQ<--+    +----------------------+
```

## D3. Database ownership

```
shared Postgres instance
 ├─ gate_monitor      (Gate/CampusOS; RLS; gate_app)      [Gate team owns migrations]
 ├─ autopilot_runtime (missions/outbox; scoped role)      [UniversityOS team]
 ├─ universityos      (tasks/audit/memory/approvals)      [UniversityOS team]
 └─ sentinel (planned)                                      [UniversityOS team]
separate instance
 └─ keycloak (postgres:16)
```

## D4. AUTOPILOT governed loop

```
task ──> permit context(Rust mem, tenant/scope) ─> select agent ─> LLM plan
   ─> Rust POLICY CHECK (deny-by-default) ──[high-impact]──> human APPROVAL
   ─> execute authorized ops ─> observe ─> recover(bounded) ─> verify ─> AUDIT
   (LLM plan ≠ permission; approval bound to action+target+params, expires_at)
```

## D5. Resource allocation (recommended profile, planning only)

```
Host RAM 15.3G  ~4.9G free under Gate load
 ├─ Ollama qwen2.5:3b            ≤2.0G  (systemd cap 2.6/3.0)
 ├─ Gate Monitor + monitoring     ~1.1G (existing)
 ├─ UniversityOS new services     ~1.1G (policy 80, mem 100, ap 250, worker 300, web 350)
 └─ Postgres shared / Redis ns    shared (marginal)
 TOTAL new ≈ 1.3–1.5G  ->  fits with headroom; verify live before commit.
```
