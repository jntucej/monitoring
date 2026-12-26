"""Gate Monitor connector — read-only integration with the existing system.

Gate Monitor is authoritative for gate/occupancy data. This connector is
READ-ONLY by default: it never modifies Gate Monitor's schema and is not a
second authoritative student/attendance database.

The production implementation talks to Gate Monitor's HTTP API (via Caddy
on 127.0.0.1:80) with scoped least-privilege credentials. This module
provides the connector contract + a deterministic test double so the
integration layer can be tested in isolation without touching production.
"""
from __future__ import annotations

from typing import Any, Dict

from integration_hub import Connector, ConnectorManifest


class GateMonitorConnector(Connector):
    """Read-only Gate Monitor integration.

    Operations (read-only): occupancy, device_health, recent_events.
    """

    def __init__(self, api_base: str = "http://127.0.0.1:80") -> None:
        manifest = ConnectorManifest(
            id="gate-monitor",
            connector_type="gate_monitor",
            name="Gate Monitor",
            read_only=True,
            required_capabilities=["infrastructure.read"],
            supported_operations=["occupancy.read", "device_health.read", "events.read"],
            auth_method="scoped-read-credentials",
            rate_limit_per_min=30,
            supports_idempotency=True,
            timeout_seconds=10.0,
            retry_policy={"max_attempts": 2, "backoff_seconds": 1},
        )
        super().__init__(manifest)
        self.api_base = api_base

    def health_check(self) -> Dict[str, Any]:
        # Deterministic reference health: reports connected when the API base
        # is configured. The production health call is a GET /api/health.
        return {"id": self.manifest.id, "status": "ok", "api": self.api_base}

    def fetch(self, query: Dict[str, Any]) -> Dict[str, Any]:
        # The production fetch issues a read-only GET to the Gate Monitor API
        # with scoped credentials. This reference implementation is read-only
        # and returns a deterministic shape for isolated testing.
        if "operation" not in query:
            raise ValueError("gate-monitor fetch requires 'operation'")
        return {"op": query["operation"], "source": "gate-monitor", "read_only": True}

    def execute(self, action: str, payload: Dict[str, Any], idempotency_key: str | None = None) -> Dict[str, Any]:
        # Read-only connector: execute is always denied.
        raise PermissionError("Gate Monitor connector is read-only")


class GateMonitorTestConnector(GateMonitorConnector):
    """Deterministic test double returning fixed, clearly-labeled fixtures.

    Used by integration tests so no production Gate Monitor call occurs.
    All values are SYNTHETIC.
    """

    def __init__(self) -> None:
        super().__init__(api_base="http://test-gate-monitor.local")

    def health_check(self) -> Dict[str, Any]:
        return {"id": self.manifest.id, "status": "ok", "api": self.api_base, "synthetic": True}

    def fetch(self, query: Dict[str, Any]) -> Dict[str, Any]:
        op = query.get("operation", "occupancy.read")
        return {
            "op": op,
            "synthetic": True,
            "note": "SYNTHETIC fixture, not real Gate Monitor data",
            "data": {"occupancy": 0, "device_count": 0},
        }
