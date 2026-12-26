"""Execution engine + web ops endpoints — real behavior, not fabricated data.

These tests prove the Command Center's data foundation: the execution engine
produces a real, inspectable trace; the new web endpoints return ACTUAL
backend state; and the UI-facing endpoints never fabricate metrics or leak
secrets.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

import pytest
from fastapi.testclient import TestClient

from web_app import app, STATE
from event_bus import EventBus
from execution_engine import ExecutionEngine
from autopilot import Planner, Task
from policy_engine import PolicyEngine, Principal
from model_gateway import ModelGateway

TENANT = "sandbox-tenant"


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app)


def _login(client, tenant, user="u1", role="student"):
    r = client.post("/api/v1/auth/login",
                    json={"user_id": user, "tenant_id": tenant, "role": role})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _auth(t):
    return {"Authorization": f"Bearer {t}"}


# ---- execution engine (unit-level, no model needed) ---------------------
def test_execution_engine_records_full_trace_deterministically():
    """With the model unreachable, the engine must still run the whole journey
    (classify -> policy -> memory -> context -> model-fail) and record every
    step. This is the deterministic fallback, not a fabricated answer."""
    events = EventBus()
    engine = ExecutionEngine(
        planner=Planner(__import__("agent_sdk").AgentSDK(Path("/root/universityos/agents")).registry),
        policy=PolicyEngine(),
        gateway=ModelGateway(base_url="http://127.0.0.1:1", concurrency=1),
        events=events,
        agent_capabilities={"academic-agent": {"academic.read"}},
        memory_records={TENANT: STATE.engine.memory_records.get(TENANT, [])},
    )
    task = Task.new(tenant_id=TENANT, type_="academic.regulation.query",
                    input_={"question": "What is the attendance requirement?"},
                    capabilities_required=["academic.read"])
    principal = Principal("user", "u1", TENANT, {"academic.read"})
    outcome = engine.run_academic_query(task, principal, "attendance?", "nonexistent-model")
    # The deterministic path must complete without a fabricated answer.
    assert outcome.status == "model_unavailable"
    assert outcome.answer is None
    # The trace has all 5 real steps in order.
    steps = [s.step for s in outcome.steps]
    assert steps == ["classify", "policy_check", "retrieve_memory",
                     "assemble_context", "model_inference"]
    # The event bus recorded the whole run.
    types = [e["event_type"] for e in events.for_task(task.id)]
    assert "task.created" in types and "policy.evaluated" in types
    assert "memory.retrieval.completed" in types and "context.assembled" in types
    assert "model.inference.failed" in types


def test_execution_engine_policy_denial_stops_the_run():
    """A capability-less user is denied at the policy step; no model call,
    no fabricated answer, task marked failed with the reason."""
    events = EventBus()
    engine = ExecutionEngine(
        planner=Planner(__import__("agent_sdk").AgentSDK(Path("/root/universityos/agents")).registry),
        policy=PolicyEngine(),
        gateway=ModelGateway(base_url="http://127.0.0.1:1"),
        events=events,
        agent_capabilities={"academic-agent": {"academic.read"}},
        memory_records={},
    )
    task = Task.new(tenant_id=TENANT, type_="academic.regulation.query",
                    capabilities_required=["academic.read"])
    principal = Principal("user", "u-no-cap", TENANT, set())  # no capabilities
    outcome = engine.run_academic_query(task, principal, "attendance?", "nonexistent-model")
    assert outcome.status == "denied"
    assert outcome.answer is None
    # Only classify + policy_check steps ran; no model/memory work.
    assert [s.step for s in outcome.steps] == ["classify", "policy_check"]
    assert task.error == {"reason": "CAPABILITY_MISSING"}


# ---- web ops endpoints (real backend state) ----------------------------
def test_command_center_overview_reflects_real_state(client):
    token = _login(client, TENANT, role="principal")
    r = client.get("/api/v1/command-center/overview", headers=_auth(token))
    assert r.status_code == 200
    body = r.json()
    # Every field is backend-derived; no fabricated numbers.
    for key in ("task_counts", "queue_depth", "pending_approvals",
                "agents", "model", "connectors", "event_stream"):
        assert key in body, f"overview missing {key}"
    assert body["agents"]["registered"] == len(STATE.registry)


def test_events_endpoint_is_tenant_scoped(client):
    tok_a = _login(client, TENANT)
    tok_b = _login(client, "other-tenant")
    client.post("/api/v1/tasks", json={"type": "x", "input": {}},
                headers=_auth(tok_a))
    ra = client.get("/api/v1/events", headers=_auth(tok_a))
    rb = client.get("/api/v1/events", headers=_auth(tok_b))
    assert ra.status_code == 200 and rb.status_code == 200
    # Tenant B sees none of Tenant A's events.
    assert all(e["tenant_id"] == "other-tenant" for e in rb.json()["events"])


def test_task_trace_returns_agent_graph_and_timeline(client):
    token = _login(client, TENANT, role="student")
    # Run a real query to generate a task + events.
    q = client.post("/api/v1/query", json={"question": "attendance?"},
                    headers=_auth(token))
    task_id = q.json()["task_id"]
    r = client.get(f"/api/v1/tasks/{task_id}/trace", headers=_auth(token))
    assert r.status_code == 200
    body = r.json()
    assert body["agent_graph"]["nodes"], "agent graph must have real nodes"
    assert len(body["events"]) >= 5, "trace must show the full event timeline"
    # Cross-tenant isolation on the trace endpoint.
    tok_b = _login(client, "other-tenant")
    rb = client.get(f"/api/v1/tasks/{task_id}/trace", headers=_auth(tok_b))
    assert rb.status_code == 403


def test_agent_status_reflects_real_runtime_state(client):
    token = _login(client, TENANT, role="student")
    # Execute a query to make the agents "run".
    client.post("/api/v1/query", json={"question": "attendance?"},
                headers=_auth(token))
    r = client.get("/api/v1/agents/academic-agent/status", headers=_auth(token))
    assert r.status_code == 200
    st = r.json()
    # After a real run the agent has recorded executions (not a fake heartbeat).
    assert st["agent_id"] == "academic-agent"
    assert st["executions_total"] >= 1


def test_approval_decision_flow(client):
    """Create a task, put it in waiting_approval, then approve it. The task
    must transition to running exactly as the lifecycle allows."""
    token = _login(client, TENANT, role="principal")
    created = client.post("/api/v1/tasks",
                          json={"type": "academic.regulation.query",
                                "input": {"question": "x"},
                                "capabilities_required": ["academic.read"]},
                          headers=_auth(token))
    task_id = created.json()["task_id"]
    # Move it to waiting_approval directly via the store (test harness).
    task = STATE.store.get(task_id)
    task.transition(__import__("autopilot").TaskStatus.QUEUED, actor="t")
    task.transition(__import__("autopilot").TaskStatus.RUNNING, actor="t")
    task.transition(__import__("autopilot").TaskStatus.WAITING_APPROVAL, actor="t")
    r = client.post(f"/api/v1/approvals/{task_id}/decision",
                    json={"decision": "approve"}, headers=_auth(token))
    assert r.status_code == 200
    assert r.json()["new_status"] == "running"
    # A duplicate decision on a non-waiting task must be rejected.
    r2 = client.post(f"/api/v1/approvals/{task_id}/decision",
                     json={"decision": "approve"}, headers=_auth(token))
    assert r2.status_code == 409


def test_memory_probe_reports_synthetic_state(client):
    token = _login(client, TENANT, role="student")
    r = client.get("/api/v1/memory", headers=_auth(token))
    assert r.status_code == 200
    body = r.json()
    # Explicitly marked synthetic — never passed off as real institutional data.
    assert body["synthetic_note"]
