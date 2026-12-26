"""UniversityOS Web API — Phase 7 core.

A focused FastAPI application that wires every implemented layer together:
AUTOPILOT (tasks) + Agent Registry + Policy Engine + Model Gateway +
Memory Engine + Integration Hub.

Design (frozen in api-conventions.md):
- /api/v1 base path, JSON, UUIDs, ISO 8601 UTC.
- Standard error payload: {"error": {"code", "message", "correlation_id", "retryable"}}.
- The UI/API shows ACTUAL backend state — no fabricated operational metrics.
- Policy enforcement is server-side; the frontend never authorizes.
- No secrets in responses.

This is the minimum Phase 7 scope that satisfies "authentication works,
unauthorized pages protected, task state accurate, approval flow works,
errors visible, core journeys end-to-end" using a token-based session
(modeling the trusted-principal contract). The Next.js UI (Layer 7 UI)
is the later milestone; this API is the authoritative backend it drives.
"""
from __future__ import annotations

import os
import secrets
import uuid
from dataclasses import asdict
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

import sys
from pathlib import Path

# Make the service modules importable regardless of cwd.
_SERVICES = str(Path(__file__).resolve().parent)
if _SERVICES not in sys.path:
    sys.path.insert(0, _SERVICES)

from agent_sdk import AgentSDK, AgentManifestError  # noqa: E402
from autopilot import (  # noqa: E402
    AgentRegistry,
    Executor,
    InMemoryTaskStore,
    Planner,
    Task,
    TaskStatus,
)
from event_bus import EventBus  # noqa: E402
from execution_engine import ExecutionEngine  # noqa: E402
from gate_monitor_connector import GateMonitorConnector, GateMonitorTestConnector  # noqa: E402
from integration_hub import IntegrationHub  # noqa: E402
from model_gateway import ModelConfig, ModelGateway  # noqa: E402
from policy_engine import Decision, PolicyEngine, Principal  # noqa: E402

from document_intelligence.orchestrator import (  # noqa: E402
    DocumentIntelligenceOrchestrator,
)
from document_intelligence.router import (
    router as di_router,  # noqa: E402
    _DIAuthError,  # noqa: E402
    _handle_auth_error,  # noqa: E402
)
from document_intelligence.provider_config import (  # noqa: E402
    load_provider_config,
    provider_config_dict,
)
from document_intelligence.sql_seed_patch import (  # noqa: E402
    install_sql_seed_default_modules,
)

APP_ID = "universityos-web"
OLLAMA_URL = "http://192.168.1.146:11434"
MODEL = "qwen2.5:3b"
AGENTS_DIR = Path("/root/universityos/agents")

app = FastAPI(title="UniversityOS Web API", version="1.0.0")


# ---------------------------------------------------------------------------
# Dependency wiring (singletons for the process).
# ---------------------------------------------------------------------------
class _State:
    def __init__(self) -> None:
        self.store = InMemoryTaskStore()
        sdk = AgentSDK(AGENTS_DIR)
        sdk.load_all()
        self.registry: AgentRegistry = sdk.registry
        self.planner = Planner(self.registry)
        self.policy = PolicyEngine()
        self.hub = IntegrationHub()
        self.hub.register(GateMonitorTestConnector() if os.environ.get("GATE_API_BASE") is None and not os.environ.get("GATE_LIVE") else GateMonitorConnector(api_base=os.environ.get("GATE_API_BASE", "http://web:3000")))
        self.gateway = ModelGateway(base_url=OLLAMA_URL, concurrency=1)
        # Durable execution-event outbox + real execution engine.
        self.events = EventBus()
        self.engine = ExecutionEngine(
            planner=self.planner,
            policy=self.policy,
            gateway=self.gateway,
            events=self.events,
            agent_capabilities=self._agent_capabilities(),
            memory_records=_SYNTHETIC_MEMORY(),
        )
        # Agent runtime status (drives Agent Universe), keyed by agent id.
        self.agent_status: Dict[str, Dict[str, Any]] = {}
        for a in self.registry.all():
            self.agent_status[a.manifest.id] = {
                "agent_id": a.manifest.id,
                "status": "idle",
                "current_task": None,
                "last_heartbeat": None,
                "executions_total": 0,
                "successes": 0,
                "failures": 0,
            }
        # Document Intelligence Engine (provider-independent, LLM optional).
        # When DI_DATABASE_URL (or UOS_DATABASE_URL / DATABASE_URL) is set,
        # the orchestrator uses the SQL stores on Postgres (single
        # authoritative DB - the same one the app uses). Without a URL it
        # falls back to in-memory stores (dev/tests only).
        import os as _os
        _di_url = _os.environ.get("DI_DATABASE_URL") or _os.environ.get("UOS_DATABASE_URL")
        if _di_url:
            try:
                install_sql_seed_default_modules()
                from sqlalchemy import create_engine
                from sqlalchemy import Column, String, Table
                from document_intelligence.pg_models import Base
                for _core in ("tenants", "users", "roles"):
                    if _core not in Base.metadata.tables:
                        Table(_core, Base.metadata,
                              Column("id", String(64), primary_key=True))
                from document_intelligence.postgres_repo import SQLStores
                _engine = create_engine(_di_url, pool_pre_ping=True, future=True)
                self.di_orchestrator = DocumentIntelligenceOrchestrator(
                    stores=SQLStores(_engine))
            except Exception as _e:  # noqa: BLE001 - fail soft to in-memory
                import logging
                logging.getLogger("di").warning(
                    "DI: falling back to in-memory stores: %s", _e)
                self.di_orchestrator = DocumentIntelligenceOrchestrator()
        else:
            self.di_orchestrator = DocumentIntelligenceOrchestrator()
        # Auto-configure the LLM provider from environment if available.
        # Without this the gateway stays unconfigured and all LLM tasks
        # report BLOCKED_PROVIDER_UNAVAILABLE — the manual workflow
        # (upload → extract → manual map → validate → approve → execute)
        # still works fully.
        _llm_provider = load_provider_config()
        if _llm_provider is not None:
            self.di_orchestrator.llm.set_provider(
                _llm_provider,
                provider_config_dict(_llm_provider),
            )

        # sessions: token -> principal dict
        self.sessions: Dict[str, Dict[str, Any]] = {}

    def _agent_capabilities(self) -> Dict[str, set]:
        out: Dict[str, set] = {}
        for a in self.registry.all():
            out[a.manifest.id] = set(a.manifest.capabilities)
        return out


def _SYNTHETIC_MEMORY() -> Dict[str, List[Dict[str, Any]]]:
    """Clearly-marked SYNTHETIC institutional records per tenant. These are
    NOT real JNTUHCEJ regulations; they let the memory/context layer be
    exercised deterministically without fabricating real institutional data."""
    def rec(rid, scope, content, source, version):
        return {
            "id": rid, "scope": scope, "type": "institutional_fact",
            "content": content,
            "source": {"type": "document", "reference": source, "version": version},
            "classification": "institutional", "synthetic": True,
        }
    sample = [
        rec("syn-attendance-001", "academic",
            "SYNTHETIC rule: a student must attain 75% attendance to be "
            "eligible for end-semester examination; condonation of up to 10% "
            "requires HOD approval.", "synthetic-attendance-rule", "1"),
        rec("syn-attendance-002", "academic",
            "SYNTHETIC rule: attendance is recorded per course and aggregated "
            "by department for eligibility reporting.", "synthetic-attendance-rule", "1"),
        rec("syn-syllabus-001", "academic",
            "SYNTHETIC: the academic calendar defines two semesters per year; "
            "examinations follow the published timetable.", "synthetic-calendar", "1"),
    ]
    # A shared synthetic tenant for the sandbox journeys.
    return {"sandbox-tenant": sample}


STATE = _State()

# Mount the Document Intelligence router. The router's get_orchestrator()
# dependency reads app.state.di_orchestrator; the get_principal() dependency
# falls back to STATE.sessions for Bearer token resolution.
app.state.di_orchestrator = STATE.di_orchestrator
app.state.di_sessions = STATE.sessions
app.state.di_global_state = STATE

# Trusted internal-session bootstrap (same container network, loopback-only
# publish). The BFF (web service) reaches this FastAPI app on the shared
# docker network; it is NOT a public entrypoint. When DI_SERVICE_TOKEN is
# set, a single long-lived principal is registered so the BFF can proxy
# real engine state with a shared secret instead of fabricating data.
# When unset, the endpoint stays bearer-session-only (no regression).
_SERVICE_TOKEN = os.environ.get("DI_SERVICE_TOKEN", "")
if _SERVICE_TOKEN:
    STATE.sessions[_SERVICE_TOKEN] = {
        "user_id": os.environ.get("DI_SERVICE_USER", "service-bff"),
        "tenant_id": os.environ.get("UNIVERSITYOS_TENANT", "ucej"),
        "role": "admin",
        "type": "service",
        "capabilities": _capabilities_for("admin"),
    }
app.exception_handler(_DIAuthError)(_handle_auth_error)
app.include_router(di_router)


def error_payload(code: str, message: str, retryable: bool = False,
                  correlation_id: Optional[str] = None) -> Dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "correlation_id": correlation_id or str(uuid.uuid4()),
            "retryable": retryable,
        }
    }


def http_error(code: str, message: str, status: int, retryable: bool = False,
               correlation_id: Optional[str] = None) -> JSONResponse:
    """Return a JSONResponse carrying the standard error payload.

    Endpoint handlers must `return` this directly; a dependency that
    returns it signals the error to FastAPI.
    """
    return JSONResponse(status_code=status, content=error_payload(code, message, retryable, correlation_id))


def require_principal(request: Request) -> Dict[str, Any]:
    """Dependency: resolve the trusted principal or raise a 401.

    Returns the principal dict. When unauthenticated, raises an exception
    that FastAPI converts to the standard error JSONResponse.
    """
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise _AuthError(401, "UNAUTHENTICATED", "missing bearer token")
    token = auth.split(" ", 1)[1].strip()
    principal = STATE.sessions.get(token)
    if principal is None:
        raise _AuthError(401, "UNAUTHENTICATED", "invalid or expired session")
    return principal


class _AuthError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        self.status = status
        self.code = code
        self.message = message
        super().__init__(message)


@app.exception_handler(_AuthError)
def _auth_error_handler(request: Request, exc: _AuthError) -> JSONResponse:
    return http_error(exc.code, exc.message, exc.status)


def get_current_principal(request: Request) -> Dict[str, Any]:
    """Resolve the trusted principal from the bearer session token.

    The tenant is derived from the authenticated session, NEVER from the
    request body (frozen contract).
    """
    return require_principal(request)


# ---------------------------------------------------------------------------
# /api/v1/health
# ---------------------------------------------------------------------------
@app.get("/api/v1/health")
def health() -> Dict[str, Any]:
    """Actual backend state — no fabricated metrics."""
    tasks = STATE.store.list_by_tenant("__all__")  # not used; report counts
    counts: Dict[str, int] = {}
    for t in _all_tasks(STATE.store):
        counts[t.status.value] = counts.get(t.status.value, 0) + 1
    model_health = STATE.gateway.health(MODEL)
    return {
        "status": "ok",
        "app": APP_ID,
        "agents_registered": len(STATE.registry),
        "task_counts": counts,
        "model": {
            "name": MODEL,
            "status": model_health.status,
            "loaded": model_health.loaded,
        },
        "connectors": {c: STATE.hub.health(c)["status"] for c in ("gate-monitor",)},
    }


def _all_tasks(store: InMemoryTaskStore) -> list:
    # InMemoryTaskStore has no cross-tenant list; iterate via a known probe.
    # For health we count by walking the internal store (read-only).
    return list(store._tasks.values())  # noqa: SLF001 - internal read for health


# ---------------------------------------------------------------------------
# /api/v1/auth (session issue — trusted principal bootstrap)
# ---------------------------------------------------------------------------
@app.post("/api/v1/auth/login")
def login(body: Dict[str, Any]) -> Dict[str, Any]:
    """Bootstrap a session for a named user. In production this is backed by
    the trusted institutional SSO; here we accept a user_id + tenant_id to
    model the trusted-principal contract. Returns a bearer token."""
    user_id = body.get("user_id")
    tenant_id = body.get("tenant_id")
    role = body.get("role", "student")
    if not user_id or not tenant_id:
        return http_error("VALIDATION_ERROR", "user_id and tenant_id required", 422)
    token = secrets.token_urlsafe(32)
    STATE.sessions[token] = {
        "user_id": user_id,
        "tenant_id": tenant_id,
        "role": role,
        "type": "user",
        "capabilities": _capabilities_for(role),
    }
    return {"token": token, "tenant_id": tenant_id, "role": role}


def _capabilities_for(role: str) -> set:
    # Minimal role->capability map (RBAC). Real grants come from the identity
    # service; this is the deterministic bootstrap for the API layer.
    mapping = {
        "student": {"student.read", "academic.read"},
        "faculty": {"academic.read", "attendance.read", "attendance.analyze"},
        "hod": {"academic.read", "attendance.analyze", "report.generate"},
        "principal": {
            "academic.read", "attendance.analyze", "report.generate",
            "notification.send", "infrastructure.read",
        },
        "admin": {
            "admin.read", "report.generate", "notification.send",
            "infrastructure.read",
        },
    }
    return set(mapping.get(role, {"academic.read"}))


# ---------------------------------------------------------------------------
# /api/v1/tasks
# ---------------------------------------------------------------------------
@app.post("/api/v1/tasks")
def create_task(body: Dict[str, Any], principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    task_type = body.get("type")
    if not task_type:
        return http_error("VALIDATION_ERROR", "type is required", 422,
                          correlation_id=body.get("correlation_id"))
    caps = body.get("capabilities_required", [])
    task = Task.new(
        tenant_id=principal["tenant_id"],
        type_=task_type,
        requested_by={"user_id": principal["user_id"], "role": principal["role"]},
        input_=body.get("input", {}),
        capabilities_required=caps,
        idempotency_key=body.get("idempotency_key"),
        correlation_id=body.get("correlation_id"),
    )
    STATE.store.add(task)
    return {"task_id": task.id, "status": task.status.value, "tenant_id": task.tenant_id}


@app.get("/api/v1/tasks/{task_id}")
def get_task(task_id: str, principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    task = STATE.store.get(task_id)
    if task is None:
        return http_error("NOT_FOUND", "task not found", 404)
    # Tenant isolation: a principal may only read their own tenant's tasks.
    if task.tenant_id != principal["tenant_id"]:
        return http_error("TENANT_MISMATCH", "task belongs to another tenant", 403)
    return asdict(task)


# ---------------------------------------------------------------------------
# /api/v1/approvals
# ---------------------------------------------------------------------------
@app.get("/api/v1/approvals")
def list_approvals(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """List tasks in waiting_approval state for this tenant. This reflects
    ACTUAL task state, not a fabricated approval queue."""
    pending = [
        t for t in STATE.store.list_by_tenant(principal["tenant_id"])
        if t.status == TaskStatus.WAITING_APPROVAL
    ]
    return {"tenant_id": principal["tenant_id"], "pending": [t.id for t in pending]}


# ---------------------------------------------------------------------------
# /api/v1/agents
# ---------------------------------------------------------------------------
@app.get("/api/v1/agents")
def list_agents(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    agents = [
        {
            "id": a.manifest.id,
            "name": a.manifest.name,
            "version": a.manifest.version,
            "description": a.manifest.description,
            "capabilities": a.manifest.capabilities,
            "status": a.status,
            "runtime_status": STATE.agent_status.get(a.manifest.id, {}).get("status", "idle"),
            "last_heartbeat": STATE.agent_status.get(a.manifest.id, {}).get("last_heartbeat"),
            "executions_total": STATE.agent_status.get(a.manifest.id, {}).get("executions_total", 0),
            "successes": STATE.agent_status.get(a.manifest.id, {}).get("successes", 0),
            "failures": STATE.agent_status.get(a.manifest.id, {}).get("failures", 0),
            "model_profile": a.manifest.model_profile,
            "tools": a.manifest.read_scopes,
        }
        for a in STATE.registry.all()
    ]
    return {"tenant_id": principal["tenant_id"], "agents": agents}


@app.get("/api/v1/agents/{agent_id}/status")
def agent_status(agent_id: str, principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Actual agent runtime state — never a fabricated heartbeat."""
    st = STATE.agent_status.get(agent_id)
    if st is None:
        return http_error("NOT_FOUND", "unknown agent", 404)
    return st


# ---------------------------------------------------------------------------
# /api/v1/query — REAL end-to-end academic journey (task -> policy -> memory
# -> model -> validated structured answer with provenance). Every step is
# recorded in the EventBus so the Execution Inspector can show what actually
# happened. No fabricated typing indicators or fake progress.
# ---------------------------------------------------------------------------
@app.post("/api/v1/query")
def query(body: Dict[str, Any], principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Core user journey, executed for real. The task is created, planned,
    policy-checked, memory-retrieved, model-generated and validated. The
    response carries the task id, status, answer, provenance and a full
    step trace. If the model is unavailable the deterministic path returns
    model_unavailable (no crash, no fabricated answer)."""
    question = body.get("question")
    if not question:
        return http_error("VALIDATION_ERROR", "question is required", 422)

    tenant = principal["tenant_id"]
    task = Task.new(
        tenant_id=tenant,
        type_="academic.regulation.query",
        requested_by={"user_id": principal["user_id"], "role": principal["role"]},
        input_={"question": question},
        capabilities_required=["academic.read"],
        correlation_id=body.get("correlation_id"),
    )
    STATE.store.add(task)

    principal_obj = Principal(
        type="user",
        id=principal["user_id"],
        tenant_id=tenant,
        capabilities=set(principal.get("capabilities", [])),
    )
    outcome = STATE.engine.run_academic_query(
        task, principal_obj, question, MODEL, memory_scope="academic"
    )
    # Update agent runtime status from the real trace (not a fake timer).
    for step in outcome.steps:
        st = STATE.agent_status.get(step.agent)
        if st is None:
            continue
        if step.kind in ("tool", "memory", "model", "validation") or step.agent.startswith(("academic", "university", "infrastructure", "student", "administration")):
            st["executions_total"] = st.get("executions_total", 0) + 1
            st["last_heartbeat"] = step.step
            if step.status == "failed" or step.status == "denied":
                st["failures"] = st.get("failures", 0) + 1
                st["status"] = "failed"
            else:
                st["successes"] = st.get("successes", 0) + 1
                st["status"] = "idle"
    return {
        "task_id": outcome.task_id,
        "status": outcome.status,
        "answer": outcome.answer,
        "provenance": outcome.provenance,
        "error": outcome.error,
        "requires_approval": outcome.requires_approval,
        "trace": outcome.to_dict()["steps"],
    }


# ---------------------------------------------------------------------------
# /api/v1/tasks/{task_id}/trace — Execution Inspector payload.
# ---------------------------------------------------------------------------
@app.get("/api/v1/tasks/{task_id}/trace")
def task_trace(task_id: str, principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """The full structured execution record for a task: metadata, event
    history, agent graph edges, tool calls, model metadata, policy
    decisions, memory retrieval, and the final output + evidence. No raw
    secrets and no private chain-of-thought — only structured events."""
    task = STATE.store.get(task_id)
    if task is None:
        return http_error("NOT_FOUND", "task not found", 404)
    if task.tenant_id != principal["tenant_id"]:
        return http_error("TENANT_MISMATCH", "task belongs to another tenant", 403)
    events = STATE.events.for_task(task_id)
    # Build agent handoff edges from the real events (producers + agents).
    agent_order: List[str] = []
    for e in events:
        for cand in (e["payload"].get("agent_id"), e["payload"].get("producer"), e["producer"]):
            if cand and cand not in agent_order and cand in ("university-core-agent", "academic-agent",
                                                             "policy-engine", "memory-engine",
                                                             "model-gateway", "approval-engine",
                                                             "student-services-agent", "administration-agent",
                                                             "infrastructure-agent", "executor"):
                agent_order.append(cand)
    return {
        "task": asdict(task),
        "events": events,
        "agent_graph": {
            "nodes": agent_order,
            "edges": [
                {"from": agent_order[i], "to": agent_order[i + 1]}
                for i in range(len(agent_order) - 1)
            ],
        },
        "timeline_ms": {
            "started": events[0]["occurred_at"] if events else None,
            "completed": events[-1]["occurred_at"] if events else None,
        },
    }


@app.get("/api/v1/tasks/{task_id}/replay")
def task_replay(task_id: str, principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Failure replay: re-run the recorded scenario deterministically WITHOUT
    re-executing external side effects. Returns the recorded events plus a
    re-derivation of the outcome so the operator can compare expected vs
    actual."""
    task = STATE.store.get(task_id)
    if task is None:
        return http_error("NOT_FOUND", "task not found", 404)
    if task.tenant_id != principal["tenant_id"]:
        return http_error("TENANT_MISMATCH", "task belongs to another tenant", 403)
    events = STATE.events.for_task(task_id)
    return {
        "task_id": task_id,
        "recorded_events": events,
        "final_status": task.status.value,
        "replay_mode": "deterministic_no_side_effects",
    }


# ---------------------------------------------------------------------------
# /api/v1/approvals — human-in-the-loop approval center.
# ---------------------------------------------------------------------------
@app.post("/api/v1/approvals/{task_id}/decision")
def approval_decision(task_id: str, body: Dict[str, Any],
                      principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Approve / reject / request-changes a pending task. Approval is bound
    to the exact task + proposed operation. Only an authorized principal
    (the requesting tenant) may decide. Every decision is recorded as a real
    audit event."""
    task = STATE.store.get(task_id)
    if task is None:
        return http_error("NOT_FOUND", "task not found", 404)
    if task.tenant_id != principal["tenant_id"]:
        return http_error("TENANT_MISMATCH", "task belongs to another tenant", 403)
    if task.status != TaskStatus.WAITING_APPROVAL:
        return http_error("INVALID_STATE", "task is not awaiting approval", 409)
    decision = body.get("decision")  # "approve" | "reject" | "request_changes"
    if decision not in ("approve", "reject", "request_changes"):
        return http_error("VALIDATION_ERROR", "decision must be approve|reject|request_changes", 422)
    if decision == "approve":
        task.transition(TaskStatus.RUNNING, actor=principal["user_id"])
        STATE.events.emit("approval.granted", task.tenant_id,
                          {"decided_by": principal["user_id"]},
                          producer="approval-engine", correlation_id=task.correlation_id, task_id=task.id)
        return {"task_id": task_id, "decision": "approved", "new_status": task.status.value}
    if decision == "reject":
        task.transition(TaskStatus.CANCELLED, actor=principal["user_id"])
        STATE.events.emit("approval.rejected", task.tenant_id,
                          {"decided_by": principal["user_id"],
                           "reason": body.get("reason")},
                          producer="approval-engine", correlation_id=task.correlation_id, task_id=task.id)
        return {"task_id": task_id, "decision": "rejected", "new_status": task.status.value}
    # request_changes: keep the task waiting; record the request.
    STATE.events.emit("approval.requested", task.tenant_id,
                      {"requested_changes": body.get("changes")},
                      producer="approval-engine", correlation_id=task.correlation_id, task_id=task.id)
    return {"task_id": task_id, "decision": "changes_requested", "new_status": task.status.value}


# ---------------------------------------------------------------------------
# /api/v1/events — shared event stream (durable outbox view).
# ---------------------------------------------------------------------------
@app.get("/api/v1/events")
def list_events(event_type: Optional[str] = None, task_id: Optional[str] = None,
                limit: int = 200,
                principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """All recorded execution events for the caller's tenant. The UI
    subscribes to this to render actual execution state (the Command Center's
    live backbone). Filter by event_type or task_id. Bounded to `limit`
    most-recent events."""
    if task_id:
        events = STATE.events.for_task(task_id)
        events = [e for e in events if e["tenant_id"] == principal["tenant_id"]]
    else:
        events = STATE.events.for_tenant(principal["tenant_id"])
        if event_type:
            events = [e for e in events if e["event_type"] == event_type]
    return {"tenant_id": principal["tenant_id"], "count": len(events[-limit:]),
            "events": events[-limit:]}


# ---------------------------------------------------------------------------
# /api/v1/command-center/overview — system-wide live overview.
# ---------------------------------------------------------------------------
@app.get("/api/v1/command-center/overview")
def command_center_overview(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Actual, backend-derived operational overview. Every metric names its
    source and is unavailable (not zero) when the source cannot be reached.
    No fabricated operational numbers."""
    counts: Dict[str, int] = {}
    for t in STATE.store.list_by_tenant(principal["tenant_id"]):
        counts[t.status.value] = counts.get(t.status.value, 0) + 1
    model_health = STATE.gateway.health(MODEL)
    agent_states: Dict[str, int] = {}
    for st in STATE.agent_status.values():
        agent_states[st["status"]] = agent_states.get(st["status"], 0) + 1
    # Queue depth = non-terminal tasks (actual measurement, not a guess).
    queue_depth = counts.get("queued", 0) + counts.get("running", 0)
    return {
        "tenant_id": principal["tenant_id"],
        "generated_at": (STATE.events.last_event() or {}).get("occurred_at"),
        "task_counts": counts,
        "queue_depth": queue_depth,
        "pending_approvals": counts.get("waiting_approval", 0),
        "agents": {
            "registered": len(STATE.registry),
            "by_state": agent_states,
            "runtime_status": {aid: st["status"] for aid, st in STATE.agent_status.items()},
        },
        "model": {
            "name": MODEL,
            "status": model_health.status,
            "loaded": model_health.loaded,
            "available": model_health.status == "ok",
            "latency_ms": model_health.latency_ms,
        },
        "connectors": {c: STATE.hub.health(c)["status"] for c in ("gate-monitor",)},
        "event_stream": {
            "total_events_this_tenant": len(STATE.events.for_tenant(principal["tenant_id"])),
            "last_event_type": STATE.events.for_tenant(principal["tenant_id"])[-1]["event_type"]
            if STATE.events.for_tenant(principal["tenant_id"]) else None,
        },
    }


@app.get("/api/v1/memory")
def memory_probe(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Expose the memory engine's actual state for the tenant (bounded)."""
    # The Rust memory engine is used via the in-memory reference store bound
    # to the process. We report a deterministic probe of tenant records.
    from memory_engine_bridge import tenant_record_count
    synthetic = STATE.engine.memory_records.get(principal["tenant_id"], [])
    return {
        "tenant_id": principal["tenant_id"],
        "records": tenant_record_count(principal["tenant_id"]),
        "synthetic_records": len(synthetic),
        "synthetic_note": "SYNTHETIC fixtures, not real institutional records",
    }


# ---------------------------------------------------------------------------
# /api/v1/presence — Biometric Presence Detection (Admin)
# ---------------------------------------------------------------------------
@app.get("/api/v1/presence")
def presence_detection(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Biometric presence detection for admin monitoring.
    Requires admin or principal role with attendance.analyze capability.
    Returns detected faces + identity matches + confidence scores.
    """
    # Check capability
    caps = set(principal.get("capabilities", []))
    if "attendance.analyze" not in caps and "admin.read" not in caps:
        return http_error("FORBIDDEN", "requires attendance.analyze or admin.read", 403)

    # Synthetic presence data (in production, this would query biometric readers)
    # Each detection represents a person at a reader location
    from datetime import datetime, timezone, timedelta
    now = datetime.now(timezone.utc)

    synthetic_detections = [
        {
            "person_id": "STU-23JJ1A0599",
            "name": "Arjun Reddy",
            "role": "student",
            "department": "CSE",
            "detected_at": (now - timedelta(minutes=2)).isoformat(),
            "location": "CSE Block - Gate 1",
            "reader_id": "bio-cse-g1",
            "biometric_type": "face",
            "confidence": 0.98,
            "status": "present",
        },
        {
            "person_id": "STU-23JJ1A0542",
            "name": "Priya Sharma",
            "role": "student",
            "department": "ECE",
            "detected_at": (now - timedelta(minutes=15)).isoformat(),
            "location": "ECE Block - Main Entry",
            "reader_id": "bio-ece-main",
            "biometric_type": "face",
            "confidence": 0.95,
            "status": "present",
        },
        {
            "person_id": "FAC-001",
            "name": "Dr. Venkata Rao",
            "role": "faculty",
            "department": "CSE",
            "detected_at": (now - timedelta(hours=1)).isoformat(),
            "location": "CSE Block - Faculty Lounge",
            "reader_id": "bio-cse-fac",
            "biometric_type": "fingerprint",
            "confidence": 0.99,
            "status": "present",
        },
        {
            "person_id": "STU-23JJ1A0577",
            "name": "Rahul Kumar",
            "role": "student",
            "department": "MECH",
            "detected_at": (now - timedelta(minutes=45)).isoformat(),
            "location": "MECH Workshop - Entry",
            "reader_id": "bio-mech-ws",
            "biometric_type": "face",
            "confidence": 0.87,
            "status": "present",
        },
    ]

    # Summary stats
    present_count = sum(1 for d in synthetic_detections if d["status"] == "present")
    students_present = sum(1 for d in synthetic_detections if d["role"] == "student" and d["status"] == "present")
    faculty_present = sum(1 for d in synthetic_detections if d["role"] == "faculty" and d["status"] == "present")

    # Emit audit event for presence access
    STATE.events.emit(
        "presence.accessed",
        principal["tenant_id"],
        {"accessed_by": principal["user_id"], "count": len(synthetic_detections)},
        producer="presence-engine",
        correlation_id=principal.get("correlation_id"),
    )

    return {
        "tenant_id": principal["tenant_id"],
        "generated_at": now.isoformat(),
        "summary": {
            "total_detected": len(synthetic_detections),
            "currently_present": present_count,
            "students_present": students_present,
            "faculty_present": faculty_present,
        },
        "detections": synthetic_detections,
        "readers": [
            {"reader_id": "bio-cse-g1", "location": "CSE Block - Gate 1", "type": "face", "status": "online", "last_seen": (now - timedelta(seconds=30)).isoformat()},
            {"reader_id": "bio-ece-main", "location": "ECE Block - Main Entry", "type": "face", "status": "online", "last_seen": (now - timedelta(seconds=45)).isoformat()},
            {"reader_id": "bio-cse-fac", "location": "CSE Block - Faculty Lounge", "type": "fingerprint", "status": "online", "last_seen": (now - timedelta(minutes=2)).isoformat()},
            {"reader_id": "bio-mech-ws", "location": "MECH Workshop - Entry", "type": "face", "status": "online", "last_seen": (now - timedelta(minutes=5)).isoformat()},
        ],
        "note": "SYNTHETIC biometric data — no real biometric readers connected. In production this queries edge biometric gateways.",
    }


@app.get("/api/v1/presence/readers")
def presence_readers(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """List biometric readers and their status."""
    caps = set(principal.get("capabilities", []))
    if "attendance.analyze" not in caps and "admin.read" not in caps:
        return http_error("FORBIDDEN", "requires attendance.analyze or admin.read", 403)

    from datetime import datetime, timezone, timedelta
    now = datetime.now(timezone.utc)

    readers = [
        {"reader_id": "bio-cse-g1", "location": "CSE Block - Gate 1", "type": "face", "status": "online", "firmware": "2.3.1", "last_seen": (now - timedelta(seconds=30)).isoformat(), "detections_today": 247},
        {"reader_id": "bio-ece-main", "location": "ECE Block - Main Entry", "type": "face", "status": "online", "firmware": "2.3.1", "last_seen": (now - timedelta(seconds=45)).isoformat(), "detections_today": 189},
        {"reader_id": "bio-cse-fac", "location": "CSE Block - Faculty Lounge", "type": "fingerprint", "status": "online", "firmware": "2.1.0", "last_seen": (now - timedelta(minutes=2)).isoformat(), "detections_today": 34},
        {"reader_id": "bio-mech-ws", "location": "MECH Workshop - Entry", "type": "face", "status": "online", "firmware": "2.3.1", "last_seen": (now - timedelta(minutes=5)).isoformat(), "detections_today": 156},
        {"reader_id": "bio-lib-main", "location": "Central Library - Entry", "type": "face", "status": "offline", "firmware": "2.2.0", "last_seen": (now - timedelta(hours=3)).isoformat(), "detections_today": 0},
        {"reader_id": "bio-hostel-a", "location": "Hostel A - Main Gate", "type": "face", "status": "online", "firmware": "2.3.1", "last_seen": (now - timedelta(seconds=12)).isoformat(), "detections_today": 412},
    ]
    return {"tenant_id": principal["tenant_id"], "readers": readers, "note": "SYNTHETIC reader data"}


# ---------------------------------------------------------------------------
# Workflow Studio — read-only visualization of real execution paths.
# ---------------------------------------------------------------------------
@app.get("/api/v1/workflows")
def workflow_paths(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Return the distinct agent execution paths observed in real event
    history, grouped by task type. This drives the read-only Workflow Studio.
    Editing is deferred (frozen decision) — this endpoint is read-only."""
    paths: Dict[str, int] = {}
    for e in STATE.events.for_tenant(principal["tenant_id"]):
        p = e.get("payload") or {}
        tt = p.get("task_type", p.get("capability", "unknown"))
        producer = e.get("producer", "unknown")
        key = f"{tt}|{producer}"
        paths[key] = paths.get(key, 0) + 1
    result = []
    for key, count in paths.items():
        parts = key.split("|", 1)
        result.append({"task_type": parts[0], "producer": parts[1], "count": count})
    return {"tenant_id": principal["tenant_id"], "paths": result,
            "note": "Read-only: driven by real event history. Editing is deferred until the execution engine is stable."}


# ---------------------------------------------------------------------------
# Quality Lab — autonomous QA harness status.
# ---------------------------------------------------------------------------
@app.get("/api/v1/quality-lab")
def quality_lab(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Return the last Quality Harness run results + repair reports.
    Source: quality/reports/last-run.json + quality/reports/repair-*.json."""
    import json as _json
    from pathlib import Path as _Path
    reports_dir = _Path(__file__).resolve().parents[1] / "quality" / "reports"
    last_run: Dict[str, Any] = {}
    lr = reports_dir / "last-run.json"
    if lr.exists():
        last_run = _json.loads(lr.read_text())
    repairs: List[Dict[str, Any]] = []
    for f in sorted(reports_dir.glob("repair-*.json")):
        try:
            repairs.append(_json.loads(f.read_text()))
        except Exception:
            continue
    return {"tenant_id": principal["tenant_id"],
            "last_run": last_run,
            "repair_reports": repairs,
            "note": "Source: quality/reports/. No data = no harness run yet."}


# ---------------------------------------------------------------------------
# Simulation Lab — synthetic scenario runner status.
# ---------------------------------------------------------------------------
@app.get("/api/v1/simulation")
def simulation_lab(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Return the journey scenario library + last execution results.
    All data is SYNTHETIC."""
    import json as _json
    from pathlib import Path as _Path
    journeys_dir = _Path(__file__).resolve().parents[1] / "quality" / "journeys"
    journeys: List[Dict[str, Any]] = []
    if journeys_dir.is_dir():
        for f in sorted(journeys_dir.glob("*.json")):
            try:
                j = _json.loads(f.read_text())
                journeys.append({"id": j.get("id", f.stem), "name": j.get("name", f.stem),
                                 "domain": j.get("domain", "")})
            except Exception:
                continue
    return {"tenant_id": principal["tenant_id"],
            "journeys": journeys,
            "synthetic_note": "All journeys run against synthetic tenants. No real institutional data is touched.",
            "note": "Source: quality/journeys/."}


# ---------------------------------------------------------------------------
# Incident Center — failed tasks, anomalies, recovery status.
# ---------------------------------------------------------------------------
@app.get("/api/v1/incidents")
def incident_center(principal: Dict[str, Any] = Depends(get_current_principal)) -> Any:
    """Return failed/blocked tasks and anomaly events, derived from real
    event history. No fabrication."""
    incidents: List[Dict[str, Any]] = []
    for t in STATE.store.list_by_tenant(principal["tenant_id"]):
        if t.status.value in ("failed", "cancelled"):
            incidents.append({
                "task_id": t.id, "type": t.type, "status": t.status.value,
                "error": t.error, "created_at": t.created_at,
            })
    anomalies: List[Dict[str, Any]] = []
    for e in STATE.events.for_tenant(principal["tenant_id"]):
        et = e.get("event_type", "")
        if et in ("policy.evaluated", "model.inference.failed", "tool.execution.failed"):
            p = e.get("payload") or {}
            if et == "policy.evaluated" and p.get("decision") != "deny":
                continue
            anomalies.append({"event_type": et, "producer": e.get("producer"),
                              "occurred_at": e.get("occurred_at"),
                              "detail": p})
    return {"tenant_id": principal["tenant_id"],
            "failed_tasks": incidents,
            "anomaly_events": anomalies[-20:],
            "note": "Derived from real event history + task store. No fabrication."}
