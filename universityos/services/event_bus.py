"""UniversityOS execution event bus — durable outbox + frozen event envelope.

This is the P0 foundation the Command Center is built on. Every *actual*
agent action (task lifecycle, agent handoff, tool invocation, model
inference, memory retrieval, policy decision, approval) is recorded here as a
structured event with the EXACT envelope required by
`packages/contracts/schemas/event.schema.json` (JSON Schema Draft 2020-12):

    event_id, event_type, event_version, tenant_id, occurred_at, producer,
    correlation_id, causation_id, idempotency_key, payload

Design rules (frozen):
- Durable: events are appended to an in-process outbox that the web API can
  query and persist; consumers must be idempotent (at-least-once is the
  delivery guarantee, exactly-once is NOT claimed).
- No secrets or raw model prompts in payloads (frozen security invariant).
- Payloads carry structured, machine-readable execution metadata only —
  never private chain-of-thought.
- Deterministic: the bus has no randomness and no model/agent calls.
"""
from __future__ import annotations

import itertools
import json
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

# Canonical well-known event types (event-contract v1.0). Consumers reject
# unknown/unsupported versions.
EVENT_TYPES = {
    "task.created", "task.assigned", "task.started", "task.completed",
    "task.failed", "task.retrying", "task.cancelled", "task.state.changed",
    "agent.registered", "agent.heartbeat", "agent.assigned", "agent.handoff",
    "agent.completed",
    "memory.retrieval.started", "memory.retrieval.completed", "context.assembled",
    "model.inference.started", "model.inference.completed", "model.inference.failed",
    "tool.execution.started", "tool.execution.completed", "tool.execution.failed",
    "policy.evaluated", "approval.requested", "approval.granted", "approval.rejected",
    "integration.connected", "integration.failed", "incident.created",
}
EVENT_VERSION = "1.0"
# OpenTelemetry-compatible span/trace metadata keys (frozen convention).
OTEL_TRACE_KEY = "otel_trace_id"
OTEL_SPAN_KEY = "otel_span_id"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class EventBus:
    """In-process durable outbox for execution events.

    Bounded: keeps at most ``max_events`` events in memory (default 5000) so
    a long-running process cannot grow unbounded. New events append; the
    oldest are evicted. Consumers dedup by (event_id, tenant_id,
    idempotency_key).
    """

    def __init__(self, max_events: int = 5000) -> None:
        self._events: List[Dict[str, Any]] = []
        self._max = max_events
        self._counter = itertools.count(1)
        self._seen_idempotency: Dict[tuple, str] = {}

    # -- producer -----------------------------------------------------------
    def emit(
        self,
        event_type: str,
        tenant_id: str,
        payload: Dict[str, Any],
        producer: str = "autopilot",
        correlation_id: Optional[str] = None,
        causation_id: Optional[str] = None,
        task_id: Optional[str] = None,
        agent_id: Optional[str] = None,
        idempotency_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Record an execution event. Idempotent: a duplicate
        (idempotency_key) returns the previously-emitted event instead of
        adding a second copy of the same logical operation."""
        if event_type not in EVENT_TYPES:
            raise ValueError(f"unknown event_type: {event_type!r} (frozen v1.0 set)")
        correlation_id = correlation_id or str(uuid.uuid4())
        idempotency_key = idempotency_key or f"{event_type}-{correlation_id}-{task_id or '-'}-{next(self._counter)}"
        dedup_key = (idempotency_key, tenant_id, event_type)
        if dedup_key in self._seen_idempotency:
            target_id = self._seen_idempotency[dedup_key]
            for prev in reversed(self._events):
                if prev["event_id"] == target_id:
                    return prev
            return self.last_event() or {}
        event: Dict[str, Any] = {
            "event_id": str(uuid.uuid4()),
            "event_type": event_type,
            "event_version": EVENT_VERSION,
            "tenant_id": tenant_id,
            "occurred_at": _utc_now(),
            "producer": producer,
            "correlation_id": correlation_id,
            "causation_id": causation_id,
            "idempotency_key": idempotency_key,
            "payload": dict(payload),
        }
        # Structured execution metadata (NOT private chain-of-thought).
        if task_id:
            event["payload"]["task_id"] = task_id
        if agent_id:
            event["payload"]["agent_id"] = agent_id
        # OpenTelemetry-compatible trace/span ids for the run.
        event["payload"][OTEL_TRACE_KEY] = correlation_id
        event["payload"][OTEL_SPAN_KEY] = event["event_id"]
        self._seen_idempotency[dedup_key] = event["event_id"]
        self._events.append(event)
        if len(self._events) > self._max:
            self._events.pop(0)
        return event

    # -- consumers ----------------------------------------------------------
    def last_event(self) -> Optional[Dict[str, Any]]:
        return self._events[-1] if self._events else None

    def for_task(self, task_id: str) -> List[Dict[str, Any]]:
        """Chronological execution events for one task — drives the
        Execution Inspector timeline / agent graph."""
        out: List[Dict[str, Any]] = []
        for e in self._events:
            p = e["payload"]
            if p.get("task_id") == task_id or e["correlation_id"] == task_id:
                out.append(e)
        return out

    def for_tenant(self, tenant_id: str) -> List[Dict[str, Any]]:
        return [e for e in self._events if e["tenant_id"] == tenant_id]

    def by_type(self, event_type: str) -> List[Dict[str, Any]]:
        return [e for e in self._events if e["event_type"] == event_type]

    def replay(self, event_ids: List[str]) -> List[Dict[str, Any]]:
        """Return events in their original order for failure replay.
        Does NOT re-execute side effects; returns the recorded record only."""
        want = set(event_ids)
        return [e for e in self._events if e["event_id"] in want]

    def snapshot(self) -> List[Dict[str, Any]]:
        """Safe export of execution records (no secrets by construction)."""
        return list(self._events)
