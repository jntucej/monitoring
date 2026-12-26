"""Event bus — contract + idempotency + tenant isolation + replay tests."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

import pytest

from event_bus import EventBus, EVENT_TYPES, EVENT_VERSION


def test_event_envelope_matches_frozen_schema_fields():
    """Every emitted event must carry the exact frozen envelope fields."""
    bus = EventBus()
    e = bus.emit("task.created", "t-1", {"task_type": "x"},
                 correlation_id="corr-1", task_id="task-1")
    for field in ("event_id", "event_type", "event_version", "tenant_id",
                  "occurred_at", "producer", "correlation_id", "causation_id",
                  "idempotency_key", "payload"):
        assert field in e, f"envelope missing {field}"
    assert e["event_version"] == EVENT_VERSION
    assert e["tenant_id"] == "t-1"
    # OpenTelemetry-compatible trace metadata is attached.
    assert e["payload"]["otel_trace_id"] == "corr-1"
    assert e["payload"]["otel_span_id"] == e["event_id"]


def test_unknown_event_type_rejected():
    bus = EventBus()
    with pytest.raises(ValueError):
        bus.emit("totally.not.a.real.type", "t-1", {})


def test_idempotent_duplicate_does_not_add_second_copy():
    bus = EventBus()
    a = bus.emit("task.created", "t-1", {"task_id": "x"}, idempotency_key="key-1")
    b = bus.emit("task.created", "t-1", {"task_id": "x"}, idempotency_key="key-1")
    # Same logical operation -> same event, outbox did not grow.
    assert a["event_id"] == b["event_id"]
    assert len(bus.for_task("x")) == 1


def test_tenant_isolation_for_tenant():
    bus = EventBus()
    bus.emit("task.created", "tenant-A", {}, correlation_id="a")
    bus.emit("task.created", "tenant-B", {}, correlation_id="b")
    a = bus.for_tenant("tenant-A")
    b = bus.for_tenant("tenant-B")
    assert len(a) == 1 and len(b) == 1
    assert all(e["tenant_id"] == "tenant-A" for e in a)
    assert all(e["tenant_id"] == "tenant-B" for e in b)
    # A task's events are never mixed across tenants.
    ta = [e["correlation_id"] for e in a]
    assert "b" not in ta


def test_for_task_returns_chronological_timeline():
    bus = EventBus()
    bus.emit("task.created", "t", {}, correlation_id="c", task_id="task-1")
    bus.emit("task.started", "t", {}, correlation_id="c", task_id="task-1")
    bus.emit("task.completed", "t", {}, correlation_id="c", task_id="task-1")
    tl = bus.for_task("task-1")
    assert [e["event_type"] for e in tl] == [
        "task.created", "task.started", "task.completed"]


def test_replay_returns_recorded_events_in_order_without_side_effects():
    bus = EventBus()
    e1 = bus.emit("task.created", "t", {}, task_id="task-1")
    e2 = bus.emit("task.completed", "t", {}, task_id="task-1")
    replayed = bus.replay([e1["event_id"], e2["event_id"]])
    assert [e["event_id"] for e in replayed] == [e1["event_id"], e2["event_id"]]
    # Replay is read-only: the outbox count is unchanged.
    assert len(bus.snapshot()) == 2


def test_no_secrets_in_payloads_by_construction():
    bus = EventBus()
    e = bus.emit("model.inference.completed", "t",
                 {"model": "qwen2.5:3b", "ok": True, "tokens": 40})
    text = str(e["payload"]).lower()
    assert "sk-" not in text and "password" not in text and "api_key" not in text


def test_bounded_outbox_eviction():
    bus = EventBus(max_events=3)
    for i in range(5):
        bus.emit("task.created", "t", {"i": i}, idempotency_key=f"k{i}")
    # Only the most recent 3 are retained.
    assert len(bus.snapshot()) == 3


def test_event_types_are_the_frozen_set():
    for t in ("task.created", "task.state.changed", "agent.handoff",
              "memory.retrieval.completed", "model.inference.failed",
              "policy.evaluated", "approval.granted", "approval.rejected",
              "integration.failed", "incident.created"):
        assert t in EVENT_TYPES
