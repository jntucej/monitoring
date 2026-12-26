"""Deterministic Policy & Permission Engine (Phase 4).

Frozen in docs/contracts/permission-contract.md and docs/security/security-model.md.

Responsibilities:
- Deny-by-default capability checks.
- Tenant isolation (a principal can never cross tenants).
- Agent capability restriction: an agent's effective authority is bounded
  by both the invoking user's capabilities AND the agent's declared
  capabilities (intersection). An agent can never exceed the user.
- High-impact operations require approval bound to the exact action/target/params.
- Audit events for every decision.
- No model-generated authorization decisions.

The engine is pure Python and deterministic. It exposes a stable `decide()`
interface that the Rust policy gateway (Phase 4 completion) will mirror.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Set


class Decision(str, Enum):
    ALLOW = "allow"
    DENY = "deny"
    REQUIRE_APPROVAL = "require_approval"


@dataclass(frozen=True)
class Principal:
    type: str  # "user" | "system" | "agent"
    id: str
    tenant_id: str
    capabilities: Set[str] = field(default_factory=set)


@dataclass
class PolicyDecision:
    decision: Decision
    reason_code: str
    policy_version: str = "1.0"
    approval_required: bool = False
    audit: Dict[str, Any] = field(default_factory=dict)


class PolicyEngine:
    """Deterministic, deny-by-default policy evaluation.

    ``tenant_isolation`` is non-optional: a resource in a different tenant
    is always denied, regardless of capabilities.
    """

    def __init__(
        self,
        high_impact_actions: Optional[Set[str]] = None,
        policy_version: str = "1.0",
    ) -> None:
        # High-impact actions always require approval.
        self.high_impact: Set[str] = (
            high_impact_actions
            if high_impact_actions is not None
            else {
                "notification.send",
                "academic.record.modify",
                "finance.payment.approve",
                "exam.results.publish",
                "student.record.modify",
            }
        )
        self.policy_version = policy_version

    # -- decision ----------------------------------------------------------
    def decide(
        self,
        principal: Principal,
        resource_tenant_id: str,
        action: str,
        capability: str,
        context: Optional[Dict[str, Any]] = None,
        agent_capabilities: Optional[Set[str]] = None,
    ) -> PolicyDecision:
        context = context or {}

        # 1. Tenant isolation (hard boundary, cannot be overridden).
        if principal.tenant_id != resource_tenant_id:
            return self._deny("TENANT_MISMATCH", principal, action, resource_tenant_id)

        # 2. Deny-by-default: the principal must hold the capability.
        if capability not in principal.capabilities:
            return self._deny("CAPABILITY_MISSING", principal, action, resource_tenant_id)

        # 3. Agent restriction: when an agent acts on behalf of a user, the
        #    effective authority is the intersection of the user's
        #    capabilities and the agent's declared capabilities. The user
        #    already holds the capability (step 2); the agent must also
        #    declare it, else it exceeds the user's authority by acting
        #    outside its manifest.
        if agent_capabilities is not None and capability not in agent_capabilities:
            return self._deny(
                "AGENT_CAPABILITY_EXCEEDED", principal, action, resource_tenant_id
            )

        # 4. High-impact actions require approval (bound to exact params).
        if action in self.high_impact:
            return self._require_approval(principal, action, context)

        return PolicyDecision(
            decision=Decision.ALLOW,
            reason_code="CAPABILITY_GRANTED",
            policy_version=self.policy_version,
            approval_required=False,
            audit=self._audit(principal, action, "allow", context),
        )

    # -- approval binding --------------------------------------------------
    @staticmethod
    def action_binding_hash(action: str, target: str, params: Dict[str, Any]) -> str:
        canonical = json.dumps(
            {"action": action, "target": target, "params": params},
            sort_keys=True,
        )
        return hashlib.sha256(canonical.encode()).hexdigest()

    # -- internals ---------------------------------------------------------
    def _deny(self, code: str, principal: Principal, action: str, tenant: str) -> PolicyDecision:
        return PolicyDecision(
            decision=Decision.DENY,
            reason_code=code,
            policy_version=self.policy_version,
            approval_required=False,
            audit=self._audit(principal, action, "deny", {"reason": code, "tenant": tenant}),
        )

    def _require_approval(self, principal: Principal, action: str, context: Dict[str, Any]) -> PolicyDecision:
        target = context.get("target", "")
        params = context.get("params", {})
        binding = self.action_binding_hash(action, target, params)
        return PolicyDecision(
            decision=Decision.REQUIRE_APPROVAL,
            reason_code="APPROVAL_REQUIRED",
            policy_version=self.policy_version,
            approval_required=True,
            audit=self._audit(
                principal, action, "require_approval",
                {"binding": binding, "target": target},
            ),
        )

    @staticmethod
    def _audit(principal: Principal, action: str, outcome: str, extra: Dict[str, Any]) -> Dict[str, Any]:
        # Audit events identify actor, action, tenant, outcome, timestamp.
        from datetime import datetime, timezone

        return {
            "actor_type": principal.type,
            "actor_id": principal.id,
            "tenant_id": principal.tenant_id,
            "action": action,
            "outcome": outcome,
            "ts": datetime.now(timezone.utc).isoformat(),
            **extra,
        }
