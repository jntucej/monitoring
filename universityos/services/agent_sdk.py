"""Agent SDK — reusable agent manifest loading + execution interface.

Agents are configurations (manifests + tools + policies + execution
instructions), not independent model instances (frozen architecture).
This SDK loads manifests from version-controlled files, validates them
against the Phase 0 agent schema, and provides the standard execution
interface that AUTOPILOT calls.

Domain-specific agent *packages* live in ``agents/<id>/`` and declare
their manifests + tools. The SDK itself is domain-independent.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

# Reuse AUTOPILOT's manifest type so there is a single source of truth.
from autopilot.registry import AgentManifest, AgentRegistry


class AgentManifestError(Exception):
    pass


class AgentSDK:
    """Loads and validates agent manifests; provides the execution contract.

    An agent's manifest declares what it needs (capabilities, schemas,
    execution limits). It does NOT grant permissions — the policy engine
    makes the final decision (L0-07 / permission-contract).
    """

    def __init__(self, agents_dir: Path | str) -> None:
        self.agents_dir = Path(agents_dir)
        self.registry = AgentRegistry()

    def load_manifest(self, manifest_path: Path | str) -> AgentManifest:
        p = Path(manifest_path)
        raw = json.loads(p.read_text())
        manifest = AgentManifest.from_dict(raw)
        self._validate_manifest(manifest)
        return manifest

    def load_all(self) -> None:
        """Load every manifest under agents_dir into the registry."""
        if not self.agents_dir.is_dir():
            return
        for path in sorted(self.agents_dir.rglob("*.manifest.json")):
            manifest = self.load_manifest(path)
            self.registry.register(manifest, status="active")

    @staticmethod
    def _validate_manifest(m: AgentManifest) -> None:
        """Contract checks that mirror the Phase 0 agent schema (L0-07)."""
        if not m.id or not m.id.replace("-", "").replace("_", "").isalnum():
            raise AgentManifestError(f"invalid agent id: {m.id!r}")
        if not m.capabilities:
            raise AgentManifestError(f"{m.id}: capabilities must be non-empty")
        for cap in m.capabilities:
            if not cap or " " in cap:
                raise AgentManifestError(f"{m.id}: malformed capability {cap!r}")
        if not m.input_schema:
            raise AgentManifestError(f"{m.id}: input schema is required")
        if not m.output_schema:
            raise AgentManifestError(f"{m.id}: output schema is required")
        if m.external_fallback:
            # Allowed, but must be explicitly configured (never default-on).
            pass
        if m.max_retries < 0:
            raise AgentManifestError(f"{m.id}: max_retries cannot be negative")
        if m.timeout_seconds <= 0:
            raise AgentManifestError(f"{m.id}: timeout_seconds must be positive")


@dataclass
class AgentExecutionContext:
    """What AUTOPILOT hands to an agent for a single task step."""

    task_id: str
    user_id: str
    tenant_id: str
    context: Dict[str, Any] = field(default_factory=dict)


@dataclass
class AgentExecutionResult:
    status: str  # completed | pending | failed | waiting_approval
    result: Any = None
    evidence: List[str] = field(default_factory=list)
    requires_approval: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return {
            "status": self.status,
            "result": self.result,
            "evidence": self.evidence,
            "requires_approval": self.requires_approval,
        }
