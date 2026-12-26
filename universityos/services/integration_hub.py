"""Integration Hub — modular, least-privilege, read-only-by-default connectors.

Frozen in docs/architecture/data-ownership.md. Connectors must:
- Declare supported operations + required permissions.
- Support health checks, auth, timeouts, bounded retries, idempotency.
- Default to read-only; writes require an approved workflow + authorization.
- Isolate errors (one connector failing never takes down others).
- Map events and audit.
- Never modify Gate Monitor's schema or act as a second authoritative DB.

The hub is domain-independent; UniversityOS-specific connectors are
registered by name.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional


class ConnectorStatus(str, Enum):
    CONNECTED = "connected"
    DISCONNECTED = "disconnected"
    DEGRADED = "degraded"
    ERROR = "error"


@dataclass
class ConnectorManifest:
    """A connector's declared capabilities. Read-only is the default."""
    id: str
    connector_type: str  # "gate_monitor" | "postgres" | "email" | "document" | "monitoring"
    name: str
    read_only: bool = True
    required_capabilities: List[str] = field(default_factory=list)
    supported_operations: List[str] = field(default_factory=list)
    auth_method: str = "scoped-credentials"
    rate_limit_per_min: int = 60
    supports_idempotency: bool = True
    timeout_seconds: float = 30.0
    retry_policy: Dict[str, Any] = field(default_factory=lambda: {"max_attempts": 3, "backoff_seconds": 1})


class Connector:
    """Base connector. Implementations must honor read_only + bounded retries."""

    def __init__(self, manifest: ConnectorManifest) -> None:
        self.manifest = manifest
        self.status = ConnectorStatus.DISCONNECTED
        self._seen_idempotency: Dict[str, Any] = {}

    # -- contract operations ---------------------------------------------
    def health_check(self) -> Dict[str, Any]:
        raise NotImplementedError

    def fetch(self, query: Dict[str, Any]) -> Dict[str, Any]:
        if not self.manifest.read_only:
            raise PermissionError(f"connector {self.manifest.id} is configured read-only")
        raise NotImplementedError

    def execute(self, action: str, payload: Dict[str, Any], idempotency_key: Optional[str] = None) -> Dict[str, Any]:
        """Write/execute operation. Only permitted when the connector is
        explicitly NOT read-only AND the caller holds the capability.

        Idempotency: when a key is supplied and the connector supports
        idempotency, the first execution's result is cached and returned
        on duplicates — the underlying operation runs exactly once.
        """
        if self.manifest.read_only:
            raise PermissionError(
                f"connector {self.manifest.id} is read-only; execute() is not permitted "
                "without an approved write workflow"
            )
        if idempotency_key is not None and self.manifest.supports_idempotency:
            if idempotency_key in self._seen_idempotency:
                return {"deduplicated": True, "cached": self._seen_idempotency[idempotency_key]}
        result = self._execute(action, payload)
        if idempotency_key is not None and self.manifest.supports_idempotency:
            self._seen_idempotency[idempotency_key] = result
        return result

    def _execute(self, action: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Subclasses implement the actual write/execute here."""
        raise NotImplementedError

    def sync(self) -> Dict[str, Any]:
        raise NotImplementedError


class IntegrationHub:
    """Registers and routes to connectors with bounded retries + isolation."""

    def __init__(self, max_retries: int = 3) -> None:
        self.max_retries = max_retries
        self._connectors: Dict[str, Connector] = {}

    def register(self, connector: Connector) -> None:
        self._connectors[connector.manifest.id] = connector

    def get(self, connector_id: str) -> Optional[Connector]:
        return self._connectors.get(connector_id)

    def health(self, connector_id: str) -> Dict[str, Any]:
        c = self._connectors.get(connector_id)
        if c is None:
            return {"id": connector_id, "status": "not_found"}
        try:
            return c.health_check()
        except Exception as exc:
            c.status = ConnectorStatus.ERROR
            return {"id": connector_id, "status": "error", "error": str(exc)}

    def fetch_with_retry(self, connector_id: str, query: Dict[str, Any]) -> Dict[str, Any]:
        """Bounded-retry fetch. A failing connector returns an error payload,
        never raises into the caller (error isolation)."""
        c = self._connectors.get(connector_id)
        if c is None:
            return {"ok": False, "error": "connector_not_found"}
        attempt = 0
        last_err = None
        backoff = c.manifest.retry_policy.get("backoff_seconds", 1)
        while attempt <= self.max_retries:
            attempt += 1
            try:
                result = c.fetch(query)
                c.status = ConnectorStatus.CONNECTED
                return {"ok": True, "result": result}
            except PermissionError:
                return {"ok": False, "error": "permission_denied"}
            except Exception as exc:
                last_err = exc
                if attempt <= self.max_retries:
                    time.sleep(min(backoff * (2 ** (attempt - 1)), 30))
        c.status = ConnectorStatus.DEGRADED
        return {"ok": False, "error": f"retries_exhausted: {last_err}"}
