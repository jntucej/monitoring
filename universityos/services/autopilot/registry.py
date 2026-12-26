"""Agent registry and capability declarations.

Agents are *configurations*, not independent services or model instances
(see docs/contracts/agent-contract.md). The registry stores manifests
and exposes capability lookups. Agents operate through AUTOPILOT; they
do not self-schedule.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class AgentManifest:
    """Immutable agent manifest. A manifest declares what an agent needs;
    it does NOT grant permissions — the policy engine makes the final
    authorization decision."""

    id: str
    name: str
    version: str
    description: str
    capabilities: List[str]
    tenant_scope: str = "tenant"
    input_schema: str = ""
    output_schema: str = ""
    timeout_seconds: int = 30
    max_retries: int = 1
    max_output_tokens: int = 512
    model_profile: str = "local-small"
    external_fallback: bool = False
    read_scopes: List[str] = field(default_factory=list)
    write_scopes: List[str] = field(default_factory=list)
    approval_required_for: List[str] = field(default_factory=list)

    @classmethod
    def from_dict(cls, d: Dict[str, Any]) -> "AgentManifest":
        return cls(
            id=d["id"],
            name=d.get("name", d["id"]),
            version=d.get("version", "0.1.0"),
            description=d.get("description", ""),
            capabilities=d.get("capabilities", []),
            tenant_scope=d.get("tenant_scope", "tenant"),
            input_schema=d.get("input", {}).get("schema", ""),
            output_schema=d.get("output", {}).get("schema", ""),
            timeout_seconds=d.get("execution", {}).get("timeout_seconds", 30),
            max_retries=d.get("execution", {}).get("max_retries", 1),
            max_output_tokens=d.get("execution", {}).get("max_output_tokens", 512),
            model_profile=d.get("model", {}).get("profile", "local-small"),
            external_fallback=d.get("model", {}).get("external_fallback", False),
            read_scopes=d.get("memory", {}).get("read_scopes", []),
            write_scopes=d.get("memory", {}).get("write_scopes", []),
            approval_required_for=d.get("approval", {}).get("required_for", []),
        )


@dataclass
class AgentInfo:
    """A registered agent's runtime metadata."""

    manifest: AgentManifest
    status: str = "draft"  # draft | active | suspended | deprecated

    def capabilities(self) -> List[str]:
        return list(self.manifest.capabilities)


class AgentRegistry:
    """In-memory agent registry.

    Agents are registered by manifest. The registry is reusable outside
    UniversityOS — it has no domain assumptions (L0-15).
    """

    def __init__(self) -> None:
        self._agents: Dict[str, AgentInfo] = {}

    def register(self, manifest: AgentManifest, status: str = "active") -> None:
        key = f"{manifest.id}@{manifest.version}"
        self._agents[key] = AgentInfo(manifest=manifest, status=status)

    def get(self, agent_id: str) -> Optional[AgentInfo]:
        """Look up the latest active version of an agent by id."""
        matches = [a for a in self._agents.values() if a.manifest.id == agent_id]
        if not matches:
            return None
        # Highest version wins
        def ver_key(a: AgentInfo) -> str:
            return a.manifest.version
        return max(matches, key=ver_key)

    def all(self) -> List[AgentInfo]:
        return list(self._agents.values())

    def find_by_capability(self, capability: str) -> List[AgentInfo]:
        """Return agents that declare the given capability."""
        return [
            a for a in self._agents.values() if capability in a.manifest.capabilities
        ]

    def __len__(self) -> int:
        return len(self._agents)
