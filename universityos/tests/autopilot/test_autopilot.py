"""AUTOPILOT Core — test suite.

Covers: valid/invalid lifecycle transitions, terminal-state enforcement,
bounded retries, cancellation, idempotency, correlation, restart recovery,
registry lookups, and deterministic planner behavior.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

# Make the services/ directory importable
_SERVICES = str(Path(__file__).resolve().parents[1] / "services")
if _SERVICES not in sys.path:
    sys.path.insert(0, _SERVICES)

from autopilot import (  # noqa: E402
    AgentManifest,
    AgentRegistry,
    Executor,
    InvalidTransition,
    InMemoryTaskStore,
    PlanStep,
    Planner,
    Task,
    TaskStatus,
)

TENANT = "d0e1f2a3-b4c5-6d7e-8f90-a1b2c3d4e5f6"


def _task() -> Task:
    return Task.new(
        tenant_id=TENANT,
        type_="academic.regulation.query",
        requested_by={"user_id": "1a2b3c4d", "role": "student"},
        capabilities_required=["academic.read"],
    )


def test_valid_lifecycle_transitions():
    t = _task()
    t.transition(TaskStatus.QUEUED)
    t.transition(TaskStatus.RUNNING)
    t.transition(TaskStatus.COMPLETED)
    assert t.is_terminal


def test_invalid_transition_rejected():
    t = _task()
    t.transition(TaskStatus.QUEUED)
    t.transition(TaskStatus.RUNNING)
    t.transition(TaskStatus.COMPLETED)
    try:
        t.transition(TaskStatus.RUNNING)
        raise AssertionError("terminal -> running must be rejected")
    except InvalidTransition:
        pass


def test_terminal_states_cannot_resume():
    for terminal in (TaskStatus.COMPLETED, TaskStatus.FAILED, TaskStatus.CANCELLED):
        t = _task()
        t.transition(TaskStatus.QUEUED)
        t.transition(TaskStatus.RUNNING)
        t.transition(terminal)
        try:
            t.transition(TaskStatus.RUNNING)
            raise AssertionError(f"{terminal.value} must be terminal")
        except InvalidTransition:
            pass


def test_retrying_transitions_to_running():
    t = _task()
    t.transition(TaskStatus.QUEUED)
    t.transition(TaskStatus.RUNNING)
    t.transition(TaskStatus.RETRYING)
    t.transition(TaskStatus.RUNNING)
    assert t.status == TaskStatus.RUNNING


def test_idempotency_key_identifies_task():
    t = Task.new(tenant_id=TENANT, type_="x", idempotency_key="k1")
    t2 = Task.new(tenant_id=TENANT, type_="x", idempotency_key="k1")
    assert t.idempotency_key == t2.idempotency_key
    assert t.id != t2.id, "distinct tasks share an idempotency key, not an id"


def test_correlation_id_present():
    t = _task()
    assert t.correlation_id is not None
    assert len(t.correlation_id) == 36


def test_executor_completes_steps():
    store = InMemoryTaskStore()
    registry = AgentRegistry()
    registry.register(
        AgentManifest(
            id="academic-agent",
            name="Academic",
            version="0.1.0",
            description="x",
            capabilities=["academic.read"],
        )
    )
    planner = Planner(registry)
    t = Task.new(
        tenant_id=TENANT,
        type_="academic.regulation.query",
        capabilities_required=["academic.read"],
    )
    t.transition(TaskStatus.QUEUED)
    plan = planner.plan(t)
    assert not plan.is_empty()

    calls = []

    def agent_fn(step: PlanStep, task: Task) -> str:
        calls.append(step.action)
        return "ok"

    executor = Executor(store, agent_fn)
    result = executor.execute(t, plan)
    assert result.success
    assert t.status == TaskStatus.COMPLETED
    assert calls == ["academic.read"]


def test_executor_retries_bounded():
    store = InMemoryTaskStore()
    registry = AgentRegistry()
    registry.register(
        AgentManifest(
            id="academic-agent",
            name="Academic",
            version="0.1.0",
            description="x",
            capabilities=["academic.read"],
        )
    )
    planner = Planner(registry)
    t = Task.new(
        tenant_id=TENANT,
        type_="academic.regulation.query",
        capabilities_required=["academic.read"],
        retry_policy={"max_attempts": 3},
    )
    t.transition(TaskStatus.QUEUED)
    plan = planner.plan(t)

    attempts = {"n": 0}

    def agent_fn(step: PlanStep, task: Task) -> str:
        attempts["n"] += 1
        if attempts["n"] < 3:
            raise RuntimeError("transient failure")
        return "ok"

    executor = Executor(store, agent_fn)
    result = executor.execute(t, plan)
    assert result.success
    assert t.attempts == 3


def test_executor_fails_after_max_retries():
    store = InMemoryTaskStore()
    registry = AgentRegistry()
    registry.register(
        AgentManifest(
            id="academic-agent",
            name="Academic",
            version="0.1.0",
            description="x",
            capabilities=["academic.read"],
        )
    )
    planner = Planner(registry)
    t = Task.new(
        tenant_id=TENANT,
        type_="academic.regulation.query",
        capabilities_required=["academic.read"],
        retry_policy={"max_attempts": 2},
    )
    t.transition(TaskStatus.QUEUED)
    plan = planner.plan(t)

    def agent_fn(step: PlanStep, task: Task) -> str:
        raise RuntimeError("permanent failure")

    executor = Executor(store, agent_fn)
    result = executor.execute(t, plan)
    assert not result.success
    assert t.status == TaskStatus.FAILED
    assert t.attempts == 2


def test_executor_cancellation():
    store = InMemoryTaskStore()
    registry = AgentRegistry()
    registry.register(
        AgentManifest(
            id="academic-agent",
            name="Academic",
            version="0.1.0",
            description="x",
            capabilities=["academic.read"],
        )
    )
    planner = Planner(registry)
    t = Task.new(
        tenant_id=TENANT,
        type_="academic.regulation.query",
        capabilities_required=["academic.read"],
    )
    t.transition(TaskStatus.QUEUED)
    plan = planner.plan(t)

    def agent_fn(step: PlanStep, task: Task) -> str:
        executor.cancel(task.id)
        return "ok"

    executor = Executor(store, agent_fn)
    result = executor.execute(t, plan)
    assert not result.success
    assert t.status == TaskStatus.CANCELLED


def test_restart_recovery_requeues_nonterminal_tasks():
    """On restart, any task in a non-terminal state must be re-queued so
    execution can resume. Terminal tasks are left alone."""
    store = InMemoryTaskStore()
    t1 = Task.new(tenant_id=TENANT, type_="x", idempotency_key="a")
    t1.transition(TaskStatus.QUEUED)
    t1.transition(TaskStatus.RUNNING)
    store.add(t1)

    t2 = Task.new(tenant_id=TENANT, type_="x", idempotency_key="b")
    t2.transition(TaskStatus.QUEUED)
    t2.transition(TaskStatus.RUNNING)
    t2.transition(TaskStatus.COMPLETED)
    store.add(t2)

    stuck = store.list_by_status(TaskStatus.RUNNING)
    recovered = []
    for task in stuck:
        task.transition(TaskStatus.RETRYING, actor="recovery")
        task.transition(TaskStatus.RUNNING, actor="recovery")
        recovered.append(task.id)
    assert t1.id in recovered
    assert t2.id not in recovered, "completed task must not be recovered"


def test_registry_capability_lookup():
    registry = AgentRegistry()
    registry.register(
        AgentManifest(
            id="academic-agent",
            name="Academic",
            version="0.1.0",
            description="x",
            capabilities=["academic.read", "academic.analyze"],
        )
    )
    registry.register(
        AgentManifest(
            id="infra-agent",
            name="Infra",
            version="0.1.0",
            description="x",
            capabilities=["infrastructure.read"],
        )
    )
    assert len(registry.find_by_capability("academic.read")) == 1
    assert len(registry.find_by_capability("infrastructure.read")) == 1
    assert len(registry.find_by_capability("nonexistent")) == 0


def test_planner_missing_capability_yields_unknown_step():
    registry = AgentRegistry()
    t = Task.new(tenant_id=TENANT, type_="x", capabilities_required=["missing.cap"])
    t.transition(TaskStatus.QUEUED)
    plan = Planner(registry).plan(t)
    assert any(s.agent_id == "unknown" for s in plan.steps)


def test_autopilot_has_no_universityos_domain_assumption():
    """L0-15: the runtime's public API signatures must not reference
    UniversityOS domain identifiers (universityos, jntuh, student).
    Docstrings/comments that merely *name* the consuming project are
    acceptable; the check inspects code only, not docstrings."""
    import inspect
    import textwrap

    import autopilot

    for name in dir(autopilot):
        if name.startswith("_"):
            continue
        obj = getattr(autopilot, name)
        try:
            src = inspect.getsource(obj)
        except (OSError, TypeError):
            continue
        # Strip docstrings and comments, then inspect remaining code tokens.
        # A crude but sufficient heuristic: look for the banned tokens as
        # identifiers in a de-docstring'd view of the source.
        code = textwrap.dedent(src)
        # Remove triple-quoted docstrings (single or double).
        code = re.sub(r'""".*?"""', '', code, flags=re.S)
        code = re.sub(r"'''.*?'''", "", code, flags=re.S)
        # Remove line comments
        code = re.sub(r"^\s*#.*$", "", code, flags=re.M)
        for banned in ("universityos", "jntuh", "student"):
            assert banned not in code.lower(), f"{name} code references {banned!r}"
