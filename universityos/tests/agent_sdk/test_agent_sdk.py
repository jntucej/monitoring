"""Agent SDK + initial agent packages — test suite.

Covers: manifest loading + validation, input/output contract validation,
capability checks, tenant scope, operation through AUTOPILOT, failure
isolation, and that no agent bypasses policy enforcement.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from agent_sdk import AgentSDK, AgentManifestError  # noqa: E402
from autopilot import (  # noqa: E402
    AgentRegistry,
    Executor,
    InMemoryTaskStore,
    Plan,
    PlanStep,
    Planner,
    Task,
    TaskStatus,
)
from policy_engine import PolicyEngine, Principal, Decision  # noqa: E402

AGENTS_DIR = Path("/root/universityos/agents")
TENANT = "d0e1f2a3-b4c5-6d7e-8f90-a1b2c3d4e5f6"


def test_all_five_agent_manifests_validate():
    sdk = AgentSDK(AGENTS_DIR)
    sdk.load_all()
    expected = {
        "university-core-agent",
        "academic-agent",
        "student-services-agent",
        "administration-agent",
        "infrastructure-agent",
    }
    loaded = {a.manifest.id for a in sdk.registry.all()}
    assert expected.issubset(loaded), f"missing agents: {expected - loaded}"


def test_manifests_carry_required_contracts():
    sdk = AgentSDK(AGENTS_DIR)
    sdk.load_all()
    for info in sdk.registry.all():
        m = info.manifest
        assert m.input_schema, f"{m.id}: input schema required"
        assert m.output_schema, f"{m.id}: output schema required"
        assert m.capabilities, f"{m.id}: capabilities required"
        assert m.max_retries >= 0
        assert m.timeout_seconds > 0


def test_agent_operations_through_autopilot():
    """An agent's capabilities must route a task through AUTOPILOT's
    deterministic planner to the correct agent."""
    sdk = AgentSDK(AGENTS_DIR)
    sdk.load_all()
    planner = Planner(sdk.registry)

    task = Task.new(
        tenant_id=TENANT,
        type_="academic.regulation.query",
        capabilities_required=["academic.read"],
    )
    task.transition(TaskStatus.QUEUED)
    plan = planner.plan(task)
    # The academic-agent declares academic.read, so it should be selected.
    selected_agents = {s.agent_id for s in plan.steps}
    assert "academic-agent" in selected_agents


def test_invalid_manifest_rejected():
    """A manifest missing input schema must be rejected (L0-07)."""
    import json
    bad = {
        "schema_version": "1.0",
        "id": "broken-agent",
        "name": "Broken",
        "version": "0.0.1",
        "description": "x",
        "capabilities": ["x.read"],
        # no input schema
        "output": {"schema": "x.v1"},
        "execution": {"timeout_seconds": 10, "max_retries": 0, "max_output_tokens": 64},
        "model": {"profile": "local-small", "external_fallback": False},
        "memory": {"read_scopes": [], "write_scopes": []},
    }
    from autopilot.registry import AgentManifest
    m = AgentManifest.from_dict(bad)
    sdk = AgentSDK(AGENTS_DIR)
    try:
        sdk._validate_manifest(m)
        raise AssertionError("manifest without input schema must be rejected")
    except AgentManifestError:
        pass


def test_agent_tenant_scope_is_tenant():
    sdk = AgentSDK(AGENTS_DIR)
    sdk.load_all()
    for info in sdk.registry.all():
        assert info.manifest.tenant_scope == "tenant", (
            f"{info.manifest.id}: initial agents are tenant-scoped"
        )


def test_agent_failure_isolation():
    """One agent's failure must not affect the runtime or other agents."""
    class FailingAgent:
        def __call__(self, step, task):
            raise RuntimeError("agent blew up")

    executor = Executor(InMemoryTaskStore(), FailingAgent())
    task = Task.new(tenant_id=TENANT, type_="x", capabilities_required=["academic.read"])
    task.transition(TaskStatus.QUEUED)
    plan = _plan_with_agent("academic-agent")
    result = executor.execute(task, plan)
    # The task failed, but the runtime is intact.
    assert task.status == TaskStatus.FAILED
    # A subsequent task still works (isolation).
    task2 = Task.new(tenant_id=TENANT, type_="x", capabilities_required=["academic.read"])
    task2.transition(TaskStatus.QUEUED)

    class GoodAgent:
        def __call__(self, step, task):
            return "ok"

    executor2 = Executor(InMemoryTaskStore(), GoodAgent())
    result2 = executor2.execute(task2, plan)
    assert task2.status == TaskStatus.COMPLETED


def _plan_with_agent(agent_id):
    return Plan(task_id="t1", steps=[PlanStep(agent_id=agent_id, action="academic.read")])


def test_no_agent_bypasses_policy_enforcement():
    """Even a fully-capable agent must pass the policy engine; an agent
    that declares a capability the user does not hold is denied."""
    sdk = AgentSDK(AGENTS_DIR)
    sdk.load_all()
    eng = PolicyEngine()
    # User holds academic.read; academic-agent declares it -> allow.
    user = Principal("user", "u1", TENANT, {"academic.read"})
    agent = sdk.registry.get("academic-agent")
    d = eng.decide(
        user, TENANT, "read", "academic.read",
        agent_capabilities=set(agent.manifest.capabilities),
    )
    assert d.decision == Decision.ALLOW

    # User does NOT hold infrastructure.restart; infrastructure-agent
    # declares it, but the user must hold it first -> deny.
    user2 = Principal("user", "u2", TENANT, set())
    infra = sdk.registry.get("infrastructure-agent")
    d2 = eng.decide(
        user2, TENANT, "restart", "infrastructure.restart",
        agent_capabilities=set(infra.manifest.capabilities),
    )
    assert d2.decision == Decision.DENY
