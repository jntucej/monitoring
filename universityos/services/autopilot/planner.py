"""Deterministic planner.

The planner converts a task into a sequence of plan steps. It is
deliberately *deterministic* — no LLM is used for ordinary state
transitions or planning (frozen architecture). Complex multi-agent
planning is a later extension; the base planner routes by capability.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import List, Optional

from .lifecycle import Task
from .registry import AgentRegistry


@dataclass
class PlanStep:
    agent_id: str
    action: str
    input: Optional[dict] = None
    requires_approval: bool = False


@dataclass
class Plan:
    task_id: str
    steps: List[PlanStep] = field(default_factory=list)

    def is_empty(self) -> bool:
        return not self.steps


class Planner:
    """Deterministic capability-based planner.

    Given a task and a registry, produce a plan by finding the first
    agent whose capabilities are a superset of the task's required
    capabilities. No LLM, no domain assumptions.
    """

    def __init__(self, registry: AgentRegistry) -> None:
        self.registry = registry

    def plan(self, task: Task) -> Plan:
        plan = Plan(task_id=task.id)
        if not task.capabilities_required:
            # No capability requirement: single-step no-op plan.
            plan.steps.append(
                PlanStep(agent_id="none", action="noop", requires_approval=False)
            )
            return plan

        for cap in task.capabilities_required:
            candidates = self.registry.find_by_capability(cap)
            if not candidates:
                plan.steps.append(
                    PlanStep(
                        agent_id="unknown",
                        action=f"missing_capability:{cap}",
                        requires_approval=False,
                    )
                )
                continue
            # Deterministic pick: first by agent id
            agent = min(candidates, key=lambda a: a.manifest.id)
            needs_approval = any(
                cap in agent.manifest.approval_required_for
                for cap in task.capabilities_required
            )
            plan.steps.append(
                PlanStep(
                    agent_id=agent.manifest.id,
                    action=cap,
                    input=task.input,
                    requires_approval=needs_approval,
                )
            )
        return plan
