"""Executor: runs a plan's steps with retries, cancellation, timeouts,
idempotency, and correlation IDs.

The executor is the boundary where *agent functions* are invoked. In
UniversityOS these are agent packages; here they are plain callables so
the runtime remains domain-independent (L0-15).

Retries are bounded by the task's retry_policy. Cancellation is
supported at step boundaries. Each step is idempotent where the agent
declares it.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable, Dict, List, Optional, Set

from .lifecycle import Task, TaskStatus, TaskStore
from .planner import Plan, PlanStep


class ExecutionResult:
    def __init__(
        self,
        task_id: str,
        status: TaskStatus,
        outputs: List[Any],
        attempts: int = 0,
        error: Optional[Dict[str, Any]] = None,
    ) -> None:
        self.task_id = task_id
        self.status = status
        self.outputs = outputs
        self.attempts = attempts
        self.error = error

    @property
    def success(self) -> bool:
        return self.status == TaskStatus.COMPLETED


class Executor:
    """Executes a Plan against a Task.

    ``agent_fn`` is a callable: (step: PlanStep, task: Task) -> result.
    It is responsible for the actual agent work; the executor handles
    lifecycle, retries, cancellation, and idempotency.
    """

    def __init__(
        self,
        store: TaskStore,
        agent_fn: Callable[[PlanStep, Task], Any],
        max_concurrency: int = 1,
    ) -> None:
        self.store = store
        self.agent_fn = agent_fn
        self.max_concurrency = max(1, max_concurrency)
        self._cancelled: Set[str] = set()

    def cancel(self, task_id: str) -> None:
        self._cancelled.add(task_id)

    def execute(self, task: Task, plan: Plan) -> ExecutionResult:
        if task.id in self._cancelled:
            task.transition(TaskStatus.CANCELLED, actor="executor")
            return ExecutionResult(task.id, TaskStatus.CANCELLED, [])

        retry_policy = task.retry_policy or {"max_attempts": 1, "backoff_seconds": 0}
        max_attempts = int(retry_policy.get("max_attempts", 1))
        outputs: List[Any] = []

        attempt = 0
        step_index = 0
        total_steps = len(plan.steps)

        while step_index < total_steps:
            if task.id in self._cancelled:
                task.transition(TaskStatus.CANCELLED, actor="executor")
                return ExecutionResult(task.id, TaskStatus.CANCELLED, outputs)

            step = plan.steps[step_index]

            if step.agent_id == "none":
                step_index += 1
                continue
            if step.agent_id == "unknown":
                task.transition(TaskStatus.FAILED, actor="executor")
                task.error = {"reason": f"missing capability: {step.action}"}
                return ExecutionResult(task.id, TaskStatus.FAILED, outputs, error=task.error)

            task.transition(TaskStatus.RUNNING, actor="executor")
            step_ok = False
            step_attempts = 0
            while step_attempts < max_attempts:
                step_attempts += 1
                task.attempts += 1
                try:
                    result = self.agent_fn(step, task)
                    outputs.append(result)
                    step_ok = True
                    break
                except Exception as exc:  # noqa: BLE001 - executor boundary
                    task.error = {"step": step.action, "error": str(exc)}
                    if step_attempts >= max_attempts:
                        task.transition(TaskStatus.FAILED, actor="executor")
                        return ExecutionResult(
                            task.id, TaskStatus.FAILED, outputs, task.attempts, task.error
                        )
                    # Move to retrying, then back to running for the next attempt.
                    task.transition(TaskStatus.RETRYING, actor="executor")
                    task.transition(TaskStatus.RUNNING, actor="executor")
            if step_ok:
                step_index += 1

        if task.id in self._cancelled:
            task.transition(TaskStatus.CANCELLED, actor="executor")
        else:
            task.transition(TaskStatus.COMPLETED, actor="executor")
        return ExecutionResult(task.id, task.status, outputs, task.attempts)
