"""AUTOPILOT Core — reusable task orchestration runtime.

This package is deliberately *independent* of UniversityOS domain
assumptions (L0-15). It provides:

- A task lifecycle state machine (pending -> queued -> running ->
  terminal) with deterministic transition validation.
- A bounded agent registry with capability declarations.
- A deterministic planner (no LLM for ordinary state transitions).
- Execution tracking with retries, cancellation, timeouts, idempotency,
  and correlation IDs.
- Restart recovery (tasks persisted to a durable store are re-queued
  on boot).

UniversityOS consumes AUTOPILOT through stable interfaces; the runtime
does not import UniversityOS domain code.
"""

__version__ = "1.0.0"

from .lifecycle import Task, TaskStatus, TaskStore, InMemoryTaskStore, InvalidTransition
from .registry import AgentRegistry, AgentManifest, AgentInfo
from .planner import Planner, PlanStep, Plan
from .executor import Executor, ExecutionResult

__all__ = [
    "Task",
    "TaskStatus",
    "TaskStore",
    "InMemoryTaskStore",
    "InvalidTransition",
    "AgentRegistry",
    "AgentManifest",
    "AgentInfo",
    "Planner",
    "PlanStep",
    "Plan",
    "Executor",
    "ExecutionResult",
]
