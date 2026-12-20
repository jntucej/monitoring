# Integrated University Platform — Stage 0 Discovery: Executive Summary

**Mode:** READ-ONLY DISCOVERY. No code, container, database, config, or resource change was made.
**Date:** 2026-12-17
**Scope:** UniversityOS, Campus OS, Gate Monitor, Sentinel — what exists, what runs, what is shared/isolated, integration cost and risk.

## Bottom line

The integration is far smaller and safer than the mission text implies, because most of the "three
modules" are not three separate codebases. Findings:

| System | Reality discovered | Evidence label |
|---|---|---|
| **Gate Monitor** | The production system. Next.js + Postgres17 + Redis + worker, running on the gate server as `gate_*` containers. Authoritative for gate/occupancy/visitor/attendance. | VERIFIED DEPLOYMENT (server), VERIFIED IMPLEMENTATION (repo at `/Users/akarsh/monitoring`) |
| **Campus OS** | Not a separate repository. It is the "zero-hardcoding Campus OS" domain layer **inside the Gate Monitor repo** (org_units, facilities, academic_regulations, campus topology). It is the same Postgres, same app, same roles. | VERIFIED IMPLEMENTATION (in-repo migrations + code) |
| **Sentinel** | **Does not exist as a service.** The only "Sentinel*" artifact on the host is *Sentinella* (third-party OSS system monitor). The security-intelligence role is **PROPOSED / MISSING**. There are `sentinel_*` migrations that harden gate-audit RLS, but no Sentinel service. | VERIFIED (missing), PROPOSED |
| **UniversityOS** | Local control-plane code at `/root/universityos` (gate server) and a local copy at `/Users/akarsh/Desktop/universityos/universityos`. Not running as a service. Rust memory + policy engines, AUTOPILOT, model gateway, 5 agents, 6 contracts. | PARTIAL IMPLEMENTATION (code present, not deployed); VERIFIED DEPLOYMENT = AUTOPILOT runtime only |
| **AUTOPILOT** | Running on the server as `gate_autopilot` container (Rust, `:8401`). Has its own Postgres DB `autopilot_runtime` on the shared instance. | VERIFIED DEPLOYMENT |
| **LLM layer** | Ollama `qwen2.5:3b` intended, but the RAG/M1-M3 inference path is **BROKEN** (Ollama bind-interface mismatch; llm-proxy still targets a removed OmniRoute port). | VERIFIED DEPLOYMENT (broken) |

## What this means for integration

1. **Campus OS needs no new integration.** It already lives inside Gate Monitor on one Postgres.
   UniversityOS's read-only connector is the only cross-system path that touches it.
2. **Gate Monitor isolation is trivially preserved** if UniversityOS stays a sidecar that only
   reads via the existing read-only connector and never writes, restarts, or migrates it.
3. **Sentinel is greenfield.** No working service to integrate. The mission's Flow 4
   (security incident) has no live producer. Building it is new work, not integration.
4. **The real work is UniversityOS + AUTOPILOT + CEJ OS wiring** (identity federation, health
   registry, event bus, governed task execution) — plus deciding what to do with the broken LLM path.

## Resource posture (server, from frozen budget doc, to be re-measured)

- Host: Debian 13, i7-12700 (12C/20T), 15.3 GiB RAM, ~4.9 GiB free under normal Gate load.
- Ollama capped at 2.6G/3.0G. Gate+monitoring baseline ~1.1 GiB.
- UniversityOS target footprint < 3 GiB new (policy 30-80MB, memory 30-100MB, autopilot 100-250MB,
  worker 100-300MB, web 150-350MB, model ≤2G, Redis +50-150MB).
- **Constraint:** ~4.9 GiB headroom vs ~3 GiB target footprint fits, but only if Ollama and the
  new services share the machine within that envelope. This is the tightest budget line and must
  be re-measured before Stage 1.

## Top risks / blockers

1. **Broken LLM path** — blocks any RAG / model-gated intelligence. Requires an infra decision
   (rebind Ollama) that is out of Stage 0 scope → needs explicit authorization.
2. **Sentinel missing** — Flow 4 and "security incident" capability are unbuildable without a
   source. Decide: build it, or repurpose Sentinella, or defer.
3. **Headroom tightness** — new UniversityOS services + model on an already-loaded box; need live
   numbers, not the frozen budget, before committing to shared-Postgres vs shared-host.
4. **Server currently unreachable** from this workstation (`100.124.223.58` timed out). Live
   re-measurement (Stage 0 §2) is blocked until connectivity/credentials are available.

## Decision requested before Stage 1

Approve a **shared-host / shared-Postgres-with-separate-databases / single-Ollama** target
architecture (smallest that meets workload) and confirm: (a) Sentinel is to be built (and on what
data source) or deferred; (b) whether the broken Ollama rebind is authorized for a later
implementation stage; (c) that all work proceeds in an isolated dev environment until production
authorization.

See `01_REPOSITORY_DISCOVERY.md` through `20_UNRESOLVED_QUESTIONS.md` for the full detail.
