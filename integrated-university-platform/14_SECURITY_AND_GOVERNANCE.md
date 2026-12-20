# 14 — Security & Governance

## Boundaries (non-negotiable, per mission)
- **Gate Monitor isolation:** no DB writes from UniversityOS, no AUTOPILOT bypass of the RO
  connector, no restart, no migrations, no rebuild/redeploy, no resource or config change.
  Any Gate change = separate explicit authorization.
- **Production safety (Stage 0):** read-only discovery; no restarts, no container/env/firewall/DB
  changes, no deploys, no deletes, no commit/branch modification.
- **No OmniRoute, no Water Monitor, no Kubernetes/Kafka/service mesh, no 2nd Ollama, no 2nd Postgres
  server** — none were introduced in these docs.

## Controls already present in Gate Monitor (preserve, don't break)
- RLS on `gate_monitor`; `gate_app` scoped; least-privilege grants + REVOKEs (e.g.
  `20270131000014`, `20270106000001`).
- DPoP (RFC 9449) sender-constrained refresh tokens; kiosk/machine exempt.
- LLM containment: egress allowlist, RAG sanitization, anti-jailbreak, network-isolated proxy.
- Deception tripwires / canary tokens; pgaudit `ddl,role,write`; DB-cred rotation; mTLS/step-ca
  (architecture); Falco eBPF runtime detection.
- Security baselining: trivy/CIS inventories + risk register in `docs/security-baseline/`.

## UniversityOS security model (target)
- Deny-by-default Rust policy engine; model can never grant permission.
- Tenant isolation enforced at memory retrieval + policy decision; cross-tenant override impossible.
- Approval binding to exact action/target/params with expiry.
- Central audit store for every consequential cross-service call.
- Event streams never carry secrets or raw model prompts; no PII in payloads.
- Confidential/restricted external model use disabled by default, requires institutional authorization.

## Risk register highlights (from `docs/security-baseline/risk-register.md`)
- No live security-intelligence service ("Sentinel" unimplemented; Sentinella is unrelated) →
  gap in threat detection/correlation.
- LLM path broken (Ollama bind) → document-intelligence unavailable.
- Identity federation partial (only Gate wired to Keycloak).

## Governance
- UniversityOS = coordination backbone; domains keep authority.
- AUTOPILOT governed; CEJ OS oversight-only.
- Every implementation stage ends with reproducible test evidence + resource re-measurement;
  production changes only after explicit authorization.
