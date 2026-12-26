# Agent Contract (v1.0)

Agents are **configurations, tools, policies and execution instructions — not independent services or model instances.** One shared agent runtime hosts all agents; each agent is a versioned manifest plus declared capabilities.

## Agent Manifest (machine-readable)

```yaml
schema_version: "1.0"
id: academic-agent
name: Academic Agent
version: "0.1.0"
description: >
  Answers questions using approved academic regulations,
  syllabi and academic calendar information.
tenant_scope:
  mode: tenant
capabilities:
  - academic.read
input:
  schema: "academic-query.v1"
output:
  schema: "academic-answer.v1"
execution:
  timeout_seconds: 30
  max_retries: 1
  max_output_tokens: 512
model:
  profile: local-small
  external_fallback: false
memory:
  read_scopes: [academic]
  write_scopes: []
approval:
  required_for:
    - academic.record.modify
```

## Required Fields

- Unique `id` + `version` (immutable once published; updates create new versions).
- `description` / purpose.
- `capabilities` (declarative; do not grant permission).
- `input` / `output` schema references.
- `tenant_scope` (`tenant`, `system`, or `public`).
- `memory.read_scopes` / `write_scopes`.
- `execution.timeout_seconds`, `max_retries`, `max_output_tokens`.
- `model.profile` + `external_fallback` (default false).
- `approval.required_for` (actions needing human approval).

## Execution Interface

Every agent implements the standard runtime interface:

```
execute(task, principal, context) -> {
  status: "completed" | "failed" | "waiting_approval" | "waiting_input",
  result, evidence: [provenance refs],
  requires_approval, approval_request?, error?
}
```

Rules:

- Agents operate **through AUTOPILOT**; they do not self-schedule.
- An agent can never exceed the intersection of user authority and granted capabilities.
- Agents start deterministic and read-only; write operations exist only when their approval + audit contracts exist.
- Agents use institution-approved data only. No fabricated JNTUHCEJ regulations or records.
- Failure isolation: one agent's failure never takes down the runtime; other agents continue.
