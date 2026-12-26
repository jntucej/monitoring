"""Integration Hub — test suite.

Covers: connector contract validation, read-only enforcement, bounded
retries, idempotency/duplicate handling, error isolation, and that Gate
Monitor remains read-only and unaffected.
"""
from __future__ import annotations

import sys
from pathlib import Path
from typing import Any, Dict

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from gate_monitor_connector import GateMonitorConnector, GateMonitorTestConnector  # noqa: E402
from integration_hub import Connector, ConnectorManifest, IntegrationHub  # noqa: E402


def test_gate_monitor_connector_is_read_only():
    conn = GateMonitorTestConnector()
    assert conn.manifest.read_only is True
    assert "infrastructure.read" in conn.manifest.required_capabilities


def test_read_only_execute_denied():
    """A read-only connector must reject execute() (write) operations."""
    conn = GateMonitorTestConnector()
    try:
        conn.execute("restart-device", {})
        raise AssertionError("read-only connector must not execute writes")
    except PermissionError:
        pass


def test_connector_health_check():
    hub = IntegrationHub()
    hub.register(GateMonitorTestConnector())
    health = hub.health("gate-monitor")
    assert health["status"] == "ok"
    assert health.get("synthetic") is True


def test_fetch_isolated_from_production():
    """The test connector returns clearly-labeled synthetic data; no
    production Gate Monitor call occurs."""
    hub = IntegrationHub()
    hub.register(GateMonitorTestConnector())
    result = hub.fetch_with_retry("gate-monitor", {"operation": "occupancy.read"})
    assert result["ok"] is True
    assert result["result"]["synthetic"] is True
    assert "SYNTHETIC" in result["result"]["note"]


def test_bounded_retries_then_error():
    """A connector that always fails must exhaust its retries and return
    an error payload (not raise into the caller)."""
    class FailingConnector(Connector):
        def __init__(self) -> None:
            m = ConnectorManifest(
                id="failing",
                connector_type="test",
                name="Failing",
                read_only=True,
                retry_policy={"max_attempts": 2, "backoff_seconds": 0},
            )
            super().__init__(m)

        def fetch(self, query):
            raise RuntimeError("always fails")

    hub = IntegrationHub(max_retries=2)
    hub.register(FailingConnector())
    result = hub.fetch_with_retry("failing", {})
    assert result["ok"] is False
    assert "retries_exhausted" in result["error"]


def test_idempotency_deduplicates_writes():
    """A duplicate write with the same idempotency key must not re-execute
    the protected operation."""
    class WriteConnector(Connector):
        def __init__(self) -> None:
            m = ConnectorManifest(
                id="writable",
                connector_type="test",
                name="Writable",
                read_only=False,
                supports_idempotency=True,
            )
            super().__init__(m)
            self.calls = 0

        def _execute(self, action: str, payload: Dict[str, Any]) -> Dict[str, Any]:
            self.calls += 1
            return {"action": action, "executed": True}

    conn = WriteConnector()
    first = conn.execute("send", {"to": "x"}, idempotency_key="k1")
    second = conn.execute("send", {"to": "x"}, idempotency_key="k1")
    assert first["executed"] is True
    assert second.get("deduplicated") is True, "duplicate write must be deduped"
    assert conn.calls == 1, "the protected operation must execute exactly once"


def test_error_isolation_between_connectors():
    """One connector failing must not affect another connector's health."""
    hub = IntegrationHub()
    hub.register(GateMonitorTestConnector())
    hub.health("gate-monitor")
    # A missing connector reports not_found without raising.
    missing = hub.health("does-not-exist")
    assert missing["status"] == "not_found"
    # Gate Monitor is still healthy.
    assert hub.health("gate-monitor")["status"] == "ok"


def test_unknown_connector_returns_error_payload():
    hub = IntegrationHub()
    result = hub.fetch_with_retry("ghost", {})
    assert result["ok"] is False
    assert result["error"] == "connector_not_found"
