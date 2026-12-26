"""Task lifecycle state machine.

Frozen in docs/contracts/task-contract.md.

States:
    pending -> queued -> running -> completed | failed | cancelled
                       |-> waiting_approval -> running | failed | cancelled
                       |-> waiting_input    -> running | failed | cancelled
                       |-> retrying         -> running | failed

Terminal states (completed, failed, cancelled) have no outgoing transitions.
Every state transition is validated; invalid transitions raise
InvalidTransition and are auditable.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional, Set


class TaskStatus(str, Enum):
    PENDING = "pending"
    QUEUED = "queued"
    RUNNING = "running"
    WAITING_APPROVAL = "waiting_approval"
    WAITING_INPUT = "waiting_input"
    RETRYING = "retrying"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


TERMINAL_STATES: Set[TaskStatus] = {
    TaskStatus.COMPLETED,
    TaskStatus.FAILED,
    TaskStatus.CANCELLED,
}

# Documented transition matrix (frozen in task-contract.md).
TRANSITIONS: Dict[TaskStatus, Set[TaskStatus]] = {
    TaskStatus.PENDING: {TaskStatus.QUEUED, TaskStatus.CANCELLED},
    TaskStatus.QUEUED: {TaskStatus.RUNNING, TaskStatus.CANCELLED},
    TaskStatus.RUNNING: {
        TaskStatus.COMPLETED,
        TaskStatus.FAILED,
        TaskStatus.CANCELLED,
        TaskStatus.WAITING_APPROVAL,
        TaskStatus.WAITING_INPUT,
        TaskStatus.RETRYING,
    },
    TaskStatus.WAITING_APPROVAL: {
        TaskStatus.RUNNING,
        TaskStatus.FAILED,
        TaskStatus.CANCELLED,
    },
    TaskStatus.WAITING_INPUT: {
        TaskStatus.RUNNING,
        TaskStatus.FAILED,
        TaskStatus.CANCELLED,
    },
    TaskStatus.RETRYING: {TaskStatus.RUNNING, TaskStatus.FAILED},
    # terminal: no outgoing
    TaskStatus.COMPLETED: set(),
    TaskStatus.FAILED: set(),
    TaskStatus.CANCELLED: set(),
}


class InvalidTransition(Exception):
    """Raised when a state transition violates the documented lifecycle."""

    def __init__(self, from_state: TaskStatus, to_state: TaskStatus) -> None:
        self.from_state = from_state
        self.to_state = to_state
        super().__init__(
            f"invalid task transition: {from_state.value} -> {to_state.value}"
        )


@dataclass
class Task:
    id: str
    tenant_id: str
    type: str
    status: TaskStatus = TaskStatus.PENDING
    priority: str = "normal"
    requested_by: Optional[Dict[str, Any]] = None
    input: Optional[Dict[str, Any]] = None
    assigned_agent: Optional[str] = None
    capabilities_required: List[str] = field(default_factory=list)
    correlation_id: Optional[str] = None
    idempotency_key: Optional[str] = None
    created_at: datetime = field(
        default_factory=lambda: datetime.now(timezone.utc)
    )
    updated_at: datetime = field(
        default_factory=lambda: datetime.now(timezone.utc)
    )
    schema_version: str = "1.0"
    # execution tracking
    attempts: int = 0
    retry_policy: Optional[Dict[str, Any]] = None
    history: List[Dict[str, Any]] = field(default_factory=list)
    error: Optional[Dict[str, Any]] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "tenant_id": self.tenant_id,
            "type": self.type,
            "status": self.status.value,
            "priority": self.priority,
            "requested_by": self.requested_by,
            "input": self.input,
            "assigned_agent": self.assigned_agent,
            "capabilities_required": self.capabilities_required,
            "correlation_id": self.correlation_id,
            "idempotency_key": self.idempotency_key,
            "created_at": self.created_at.isoformat(),
            "updated_at": self.updated_at.isoformat(),
            "schema_version": self.schema_version,
            "attempts": self.attempts,
            "retry_policy": self.retry_policy,
            "error": self.error,
            "history": self.history,
        }

    @classmethod
    def new(
        cls,
        tenant_id: str,
        type_: str,
        requested_by: Optional[Dict[str, Any]] = None,
        input_: Optional[Dict[str, Any]] = None,
        correlation_id: Optional[str] = None,
        idempotency_key: Optional[str] = None,
        priority: str = "normal",
        capabilities_required: Optional[List[str]] = None,
        retry_policy: Optional[Dict[str, Any]] = None,
        assigned_agent: Optional[str] = None,
    ) -> "Task":
        return cls(
            id=str(uuid.uuid4()),
            tenant_id=tenant_id,
            type=type_,
            requested_by=requested_by,
            input=input_,
            correlation_id=correlation_id or str(uuid.uuid4()),
            idempotency_key=idempotency_key,
            priority=priority,
            capabilities_required=capabilities_required or [],
            retry_policy=retry_policy,
            assigned_agent=assigned_agent,
        )

    def transition(self, to_state: TaskStatus, actor: str = "system") -> TaskStatus:
        """Validate and apply a state transition; record it in history.

        Terminal states cannot resume. Every transition is auditable.
        """
        allowed = TRANSITIONS[self.status]
        if to_state not in allowed:
            raise InvalidTransition(self.status, to_state)
        self.history.append(
            {
                "from": self.status.value,
                "to": to_state.value,
                "actor": actor,
                "ts": datetime.now(timezone.utc).isoformat(),
            }
        )
        self.status = to_state
        self.updated_at = datetime.now(timezone.utc)
        return to_state

    @property
    def is_terminal(self) -> bool:
        return self.status in TERMINAL_STATES


class TaskStore:
    """Durable task storage. Must support restart recovery."""

    def add(self, task: Task) -> None:
        raise NotImplementedError

    def get(self, task_id: str) -> Optional[Task]:
        raise NotImplementedError

    def list_by_tenant(self, tenant_id: str) -> List[Task]:
        raise NotImplementedError

    def list_by_status(self, status: TaskStatus) -> List[Task]:
        raise NotImplementedError

    def remove(self, task_id: str) -> None:
        raise NotImplementedError


class InMemoryTaskStore(TaskStore):
    """Reference implementation for tests and the default development mode."""

    def __init__(self) -> None:
        self._tasks: Dict[str, Task] = {}

    def add(self, task: Task) -> None:
        self._tasks[task.id] = task

    def get(self, task_id: str) -> Optional[Task]:
        return self._tasks.get(task_id)

    def list_by_tenant(self, tenant_id: str) -> List[Task]:
        return [t for t in self._tasks.values() if t.tenant_id == tenant_id]

    def list_by_status(self, status: TaskStatus) -> List[Task]:
        return [t for t in self._tasks.values() if t.status == status]

    def remove(self, task_id: str) -> None:
        self._tasks.pop(task_id, None)
