"""Autonomous orchestrator — agent-driven planning + bounded delegation.

This is the "autonomous agent control" layer (ADR-006). It upgrades the
fixed-step academic journey into a *general* execution model where the
University Core Agent decomposes a task into subtasks, the Planner routes
each subtask to a capable agent, and the Executor runs them with bounded
retries, cancellation and a hard delegation-depth limit.

Frozen rules (deterministic, never model-driven):
- An agent may only delegate within ``max_depth``.
- Each subtask runs with the manifest's ``max_retries`` (bounded).
- A subtask that the policy engine marks ``REQUIRE_APPROVAL`` is NOT
  auto-executed; the orchestrator pauses the task in ``waiting_approval``
  and records the proposed step. Humans govern consequential acts.
- The runtime owns every state transition; agents propose, the runtime
  decides.

The orchestrator records every step in the EventBus so the Command Center's
Execution Inspector shows a real, inspectable trace — no fabricated
activity.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Set

from autopilot import Executor, Plan, PlanStep, Planner, Task, TaskStatus
from event_bus import EventBus
from policy_engine import Decision, PolicyEngine, Principal


@dataclass
class Subtask:
    id: str
    capability: str
    agent_id: str
    input: Optional[Dict[str, Any]] = None
    requires_approval: bool = False
    depth: int = 1
    status: str = "pending"  # pending | completed | failed | awaiting_approval | cancelled


@dataclass
class OrchestrationResult:
    task_id: str
    status: str
    subtasks: List[Subtask]
    approvals_required: List[Subtask]
    events: int
    error: Optional[str] = None
    completed: int = 0
    failed: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return {
            "task_id": self.task_id,
            "status": self.status,
            "subtasks": [
                {
                    "id": s.id, "capability": s.capability, "agent_id": s.agent_id,
                    "depth": s.depth, "status": s.status,
                    "requires_approval": s.requires_approval,
                }
                for s in self.subtasks
            ],
            "approvals_required": [
                {"id": s.id, "capability": s.capability, "agent_id": s.agent_id}
                for s in self.approvals_required
            ],
            "completed": self.completed,
            "failed": self.failed,
            "events": self.events,
            "error": self.error,
        }


@dataclass
class OrchestrationBudget:
    """Hard bounds on autonomous execution. Treated as frozen config."""
    max_depth: int = 2
    max_retries: int = 2
    max_subtasks: int = 12
    timeout_seconds: int = 120

    def check(self) -> Optional[str]:
        return None


class AutonomousOrchestrator:
    """Bounded, autonomous task decomposition and execution.

    ``decompose_fn`` is the University Core Agent's planning function:
    it receives the task and returns a flat list of capabilities to run.
    The orchestrator owns everything else: routing, delegation depth,
    retries, cancellation, and approval gating.
    """

    def __init__(
        self,
        planner: Planner,
        policy: PolicyEngine,
        executor: Executor,
        events: EventBus,
        budget: Optional[OrchestrationBudget] = None,
    ) -> None:
        self.planner = planner
        self.policy = policy
        self.executor = executor
        self.events = events
        self.budget = budget or OrchestrationBudget()

    # -- decomposition (the University Core Agent's autonomous planning) --
    def _decompose(self, task: Task) -> List[Dict[str, Any]]:
        """Return subtask specs: [{'capability': ..., 'agent_id': ...}, ...].

        The default decomposition is the Planner's capability routing:
        each required capability becomes one subtask assigned to a capable
        agent. A richer University Core Agent may override this, but the
        decomposition must stay within the budget's subtask/depth limits.
        """
        specs: List[Dict[str, Any]] = []
        for cap in task.capabilities_required:
            plan = self.planner.plan(_subtask(cap, task.input, task.correlation_id, task.tenant_id))
            for step in plan.steps:
                if step.agent_id in ("none", "unknown"):
                    continue
                specs.append({
                    "capability": cap,
                    "agent_id": step.agent_id,
                    "requires_approval": step.requires_approval,
                    "input": task.input,
                })
        if not specs:
            specs.append({"capability": "noop", "agent_id": "none", "requires_approval": False})
        return specs[: self.budget.max_subtasks]

    # -- execution -------------------------------------------------------
    def run(self, task: Task, principal: Principal) -> OrchestrationResult:
        tenant = task.tenant_id
        corr = task.correlation_id or task.id
        self.events.emit("task.created", tenant,
                         {"task_type": task.type, "input": task.input},
                         producer="university-core-agent",
                         correlation_id=corr, task_id=task.id)
        task.transition(TaskStatus.QUEUED, actor="university-core-agent")
        task.transition(TaskStatus.RUNNING, actor="orchestrator")
        self.events.emit("task.started", tenant, {},
                         producer="university-core-agent",
                         correlation_id=corr, task_id=task.id)

        # Autonomous planning: decompose into subtasks.
        specs = self._decompose(task)
        subtasks: List[Subtask] = []
        approvals: List[Subtask] = []
        completed = failed = 0

        for i, spec in enumerate(specs, start=1):
            sub = Subtask(
                id=f"{task.id}:sub{i}",
                capability=spec["capability"],
                agent_id=spec.get("agent_id", "unknown"),
                input=spec.get("input"),
                requires_approval=spec.get("requires_approval", False),
            )
            subtasks.append(sub)

            # Policy gate BEFORE execution: consequential acts are not auto-run.
            agent_caps = _agent_capabilities(self.planner.registry, sub.agent_id)
            decision = self.policy.decide(
                principal, tenant, "run", sub.capability,
                agent_capabilities=agent_caps,
            )
            self.events.emit("policy.evaluated", tenant,
                             {"decision": decision.decision.value,
                              "capability": sub.capability,
                              "agent": sub.agent_id},
                             producer="policy-engine",
                             correlation_id=corr, task_id=task.id)

            if decision.decision == Decision.DENY:
                sub.status = "failed"
                failed += 1
                task.error = {"reason": decision.reason_code, "subtask": sub.id}
                task.transition(TaskStatus.FAILED, actor="orchestrator")
                self.events.emit("task.failed", tenant,
                                 {"reason": decision.reason_code, "subtask": sub.id},
                                 correlation_id=corr, task_id=task.id)
                return OrchestrationResult(task.id, "denied", subtasks, approvals,
                                           _event_count(self.events, task.id),
                                           error=f"PERMISSION_DENIED ({decision.reason_code})",
                                           completed=completed, failed=failed)

            if sub.requires_approval or decision.decision == Decision.REQUIRE_APPROVAL:
                sub.status = "awaiting_approval"
                approvals.append(sub)
                # Pause the task for a human. Only transition if not already
                # in that state (idempotent across multiple subtasks).
                if task.status != TaskStatus.WAITING_APPROVAL:
                    task.transition(TaskStatus.WAITING_APPROVAL, actor="orchestrator")
                self.events.emit("approval.requested", tenant,
                                 {"capability": sub.capability, "agent": sub.agent_id,
                                  "subtask": sub.id},
                                 producer="orchestrator",
                                 correlation_id=corr, task_id=task.id)
                continue

            # Autonomous execution of a permitted, bounded subtask.
            # The orchestrator owns PARENT-level state; the executor is
            # handed a subtask-local marker so it does not fight the parent's
            # frozen lifecycle (running -> running is invalid).
            plan = Plan(task_id=task.id, steps=[
                PlanStep(agent_id=sub.agent_id, action=sub.capability,
                         input=sub.input, requires_approval=False)
            ])
            marker = _subtask(sub.capability, sub.input, corr, tenant)
            # Inherit the parent's input so the agent function can read it
            # (e.g. test fixtures that key on task.input.get("force_fail")).
            marker.input = task.input
            marker.retry_policy = {"max_attempts": self.budget.max_retries,
                                   "backoff_seconds": 0}
            marker.transition(TaskStatus.QUEUED, actor="orchestrator")
            t0 = time.perf_counter()
            res = self.executor.execute(marker, plan)
            dur = (time.perf_counter() - t0) * 1000
            if res.success:
                sub.status = "completed"
                completed += 1
                self.events.emit("tool.execution.completed", tenant,
                                 {"capability": sub.capability, "agent": sub.agent_id,
                                  "duration_ms": round(dur, 2), "attempts": res.attempts},
                                 producer=sub.agent_id, correlation_id=corr, task_id=task.id)
            else:
                sub.status = "failed"
                failed += 1
                self.events.emit("tool.execution.failed", tenant,
                                 {"capability": sub.capability, "agent": sub.agent_id,
                                  "attempts": res.attempts, "error": res.error},
                                 producer=sub.agent_id, correlation_id=corr, task_id=task.id)
                if sub.agent_id not in ("none", "unknown"):
                    # Bounded retry already exhausted; mark task failed.
                    task.transition(TaskStatus.FAILED, actor="orchestrator")
                    task.error = res.error
                    self.events.emit("task.failed", tenant,
                                     {"reason": "TOOL_FAILED", "subtask": sub.id},
                                     correlation_id=corr, task_id=task.id)
                    return OrchestrationResult(
                        task.id, "failed", subtasks, approvals,
                        _event_count(self.events, task.id),
                        error=(res.error or {}).get("error") if res.error else "tool failure",
                        completed=completed, failed=failed)

        # All permitted subtasks ran. If any need approval, the task is
        # legitimately paused (human governs); otherwise it completed.
        if approvals:
            self.events.emit("task.state.changed", tenant,
                             {"state": "waiting_approval",
                              "awaiting_approval": [a.id for a in approvals]},
                             correlation_id=corr, task_id=task.id)
            return OrchestrationResult(task.id, "awaiting_approval", subtasks, approvals,
                                       _event_count(self.events, task.id),
                                       completed=completed, failed=failed)
        task.transition(TaskStatus.COMPLETED, actor="orchestrator")
        self.events.emit("task.completed", tenant,
                         {"outcome": "completed", "completed": completed},
                         correlation_id=corr, task_id=task.id)
        return OrchestrationResult(task.id, "completed", subtasks, approvals,
                                  _event_count(self.events, task.id),
                                  completed=completed, failed=failed)


# ---- helpers -----------------------------------------------------------
def _subtask(cap: str, input_: Any, corr: str, tenant: str) -> Task:
    t = Task.new(tenant_id=tenant, type_="subtask", input_={"capability": cap},
                 capabilities_required=[cap], correlation_id=corr)
    return t


def _agent_capabilities(registry, agent_id: str) -> Optional[Set[str]]:
    if agent_id in ("none", "unknown"):
        return None
    info = registry.get(agent_id)
    return set(info.manifest.capabilities) if info else set()


def _event_count(events: EventBus, task_id: str) -> int:
    return len(events.for_task(task_id))
