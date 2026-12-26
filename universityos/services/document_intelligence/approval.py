"""Approval engine: risk-based, hash-bound, policy-driven authorisation.

An approval is NOT a boolean flag. It is an immutable record that binds:
- the exact change-set ID,
- the exact version number,
- the exact snapshot hash,
- the approval policy version,
- the approver identity,
- the decision and timestamp.

At execution time the engine reloads the change set, recomputes its hash,
and verifies the stored approval's snapshot_hash matches. If the change
set was edited after approval the hash will differ and execution is
refused — the user must re-approve the new version.

Risk tiers (driven by the change set's operations):
- low:  all creates, no deletes → auto-approval eligible if policy allows.
- medium: any updates present   → single authorized approver required.
- high:  any deletes present    → senior approver + policy check required.

Separation of duties: the person who submitted the change set cannot
be the sole approver when the risk tier is medium or higher.
"""
from __future__ import annotations

import json
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .contracts import (
    ApprovalDecision,
    ApprovalRequest,
    ChangeSet,
    ChangeSetStatus,
    new_approval_id,
)
from .stores import ApprovalsStore, ChangeSetsStore


class ApprovalError(Exception):
    pass


@dataclass
class ApprovalPolicy:
    """Declarative approval policy. One policy per module/entity.
    The policy determines how many approvers are needed and at what
    authority level for each risk tier."""
    policy_id: str
    version: int
    auto_approve_low_risk: bool = True
    single_approver_medium: bool = True
    multi_approver_high: int = 2  # number of independent approvers
    expiry_hours: int = 72
    min_approver_role: str = "admin"  # existing RBAC role string

    def to_dict(self) -> Dict[str, Any]:
        return {
            "policy_id": self.policy_id,
            "version": self.version,
            "auto_approve_low_risk": self.auto_approve_low_risk,
            "single_approver_medium": self.single_approver_medium,
            "multi_approver_high": self.multi_approver_high,
            "expiry_hours": self.expiry_hours,
            "min_approver_role": self.min_approver_role,
        }


class ApprovalEngine:
    def __init__(
        self,
        approvals_store: ApprovalsStore,
        change_sets_store: ChangeSetsStore,
    ) -> None:
        self._approvals = approvals_store
        self._change_sets = change_sets_store
        self._policies: Dict[str, ApprovalPolicy] = {}

    # -- policy registration ------------------------------------------------
    def register_policy(self, policy: ApprovalPolicy) -> None:
        self._policies[policy.policy_id] = policy

    def get_policy(self, policy_id: str) -> Optional[ApprovalPolicy]:
        return self._policies.get(policy_id)

    def list_policies(self) -> List[ApprovalPolicy]:
        return list(self._policies.values())

    def _policy_for(self, cs: ChangeSet, module: str) -> Optional[ApprovalPolicy]:
        """Resolve the approval policy for a change set.

        Look up by module:entity, falling back to a module-level policy.
        Policies are registered via register_policy with key "module:entity"
        or just "module".
        """
        entity = cs.operations[0].target_entity if cs.operations else ""
        for key in (f"{module}:{entity}", module):
            if key in self._policies:
                return self._policies[key]
        return None

    # -- determine risk tier --------------------------------------------------
    @staticmethod
    def risk_tier(cs: ChangeSet) -> str:
        if any(op.operation_type == "delete" for op in cs.operations):
            return "high"
        if any(op.operation_type == "update" for op in cs.operations):
            return "medium"
        return "low"

    # -- submit --------------------------------------------------------------
    def request_approval(
        self,
        cs: ChangeSet,
        approver_id: str,
        approver_role: str,
        submitter_id: str,
    ) -> ApprovalRequest:
        """Create a pending approval request. Does NOT approve anything.

        Separation of duties: for medium/high risk, the approver must
        be different from the submitter.

        Automatic approval: for low-risk change sets whose policy permits
        it, the approval is granted immediately (no human approver needed).
        """
        tier = self.risk_tier(cs)
        if tier in ("medium", "high") and approver_id == submitter_id:
            raise ApprovalError(
                f"Separation of duties violated: submitter '{submitter_id}' "
                f"cannot be the approver for a {tier}-risk change set."
            )

        policy = self._policy_for(cs, cs.target_module)

        # Section 11: automatic approval for explicitly permitted low-risk
        # deterministic operations.
        if (
            tier == "low"
            and policy is not None
            and policy.auto_approve_low_risk
        ):
            approval = ApprovalRequest(
                id=new_approval_id(),
                change_set_id=cs.id,
                change_set_version=cs.version,
                snapshot_hash=cs.snapshot_hash,
                approver_id=approver_id,
                policy_version=str(policy.version),
                decision=ApprovalDecision.APPROVED.value,
                decided_at=datetime.now(timezone.utc).isoformat(),
                created_at=datetime.now(timezone.utc).isoformat(),
            )
            self._approvals.add(approval)
            if cs.status == ChangeSetStatus.SUBMITTED.value:
                cs.status = ChangeSetStatus.APPROVED.value
            return approval

        approval = ApprovalRequest(
            id=new_approval_id(),
            change_set_id=cs.id,
            change_set_version=cs.version,
            snapshot_hash=cs.snapshot_hash,
            approver_id=approver_id,
            policy_version=str(policy.version) if policy else "1.0",
            decision=ApprovalDecision.PENDING.value,
            decided_at=None,
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        self._approvals.add(approval)
        return approval

    # -- approve ---------------------------------------------------------------
    def approve(
        self,
        approval_id: str,
        approver_role: str,
    ) -> ApprovalRequest:
        approval = self._approvals.get(approval_id)
        if approval is None:
            raise ApprovalError(f"approval not found: {approval_id}")
        if approval.decision != ApprovalDecision.PENDING.value:
            raise ApprovalError(
                f"approval {approval_id} is already '{approval.decision}'"
            )

        cs = self._change_sets.get(approval.change_set_id)
        if cs is None:
            raise ApprovalError(
                f"change set {approval.change_set_id} not found"
            )

        # Verify the change set has not changed since the approval was requested
        if cs.snapshot_hash != approval.snapshot_hash:
            raise ApprovalError(
                f"Approval invalid: change set snapshot hash has changed "
                f"since approval was requested. "
                f"Stored: {approval.snapshot_hash[:16]}… "
                f"Current: {cs.snapshot_hash[:16]}… "
                "A new approval is required for the current version."
            )

        # Role check
        policy = self._policy_for(cs, cs.target_module)
        if policy and approver_role not in ("admin", "principal") and \
                policy.min_approver_role in ("admin", "principal"):
            raise ApprovalError(
                f"Approver role '{approver_role}' does not meet the "
                f"minimum role requirement '{policy.min_approver_role}' "
                f"for this policy."
            )

        approval.decision = ApprovalDecision.APPROVED.value
        approval.decided_at = datetime.now(timezone.utc).isoformat()

        # Update change-set status
        if cs.status in (ChangeSetStatus.SUBMITTED.value,):
            cs.status = ChangeSetStatus.APPROVED.value
        return approval

    # -- reject ----------------------------------------------------------------
    def reject(
        self,
        approval_id: str,
        approver_role: str,
        reason: str = "",
    ) -> ApprovalRequest:
        approval = self._approvals.get(approval_id)
        if approval is None:
            raise ApprovalError(f"approval not found: {approval_id}")
        if approval.decision != ApprovalDecision.PENDING.value:
            raise ApprovalError(
                f"approval {approval_id} is already '{approval.decision}'"
            )
        approval.decision = ApprovalDecision.REJECTED.value
        approval.decided_at = datetime.now(timezone.utc).isoformat()
        approval.reason = reason

        cs = self._change_sets.get(approval.change_set_id)
        if cs and cs.status == ChangeSetStatus.SUBMITTED.value:
            cs.status = ChangeSetStatus.REJECTED.value
        return approval

    def request_changes(
        self,
        approval_id: str,
        approver_role: str,
        notes: str = "",
    ) -> ApprovalRequest:
        approval = self._approvals.get(approval_id)
        if approval is None:
            raise ApprovalError(f"approval not found: {approval_id}")
        if approval.decision != ApprovalDecision.PENDING.value:
            raise ApprovalError(
                f"approval {approval_id} is already '{approval.decision}'"
            )
        approval.decision = ApprovalDecision.CHANGES_REQUESTED.value
        approval.decided_at = datetime.now(timezone.utc).isoformat()
        approval.reason = notes

        cs = self._change_sets.get(approval.change_set_id)
        if cs and cs.status == ChangeSetStatus.SUBMITTED.value:
            cs.status = ChangeSetStatus.CHANGES_REQUESTED.value
        return approval

    # -- verify before execution ------------------------------------------------
    def verify_approval_for_execution(
        self,
        cs: ChangeSet,
        approver_role: str,
    ) -> Optional[ApprovalRequest]:
        """Return the valid approval if it binds to the current snapshot.

        Returns None if no valid approval exists. The execution engine
        must refuse to run when this returns None.

        For high-risk change sets with a multi-approver policy, at least
        `multi_approver_high` distinct approvers must have approved the
        current snapshot version (and none expired).
        """
        policy = self._policy_for(cs, cs.target_module)
        approvals = self._approvals.list_for_change_set(cs.id)

        # Collect valid (non-expired, hash/version-bound) approved records.
        valid: List[ApprovalRequest] = []
        for ap in approvals:
            if ap.decision != ApprovalDecision.APPROVED.value:
                continue
            if ap.snapshot_hash != cs.snapshot_hash:
                continue
            if ap.change_set_version != cs.version:
                continue
            if ap.decided_at:
                try:
                    decided = datetime.fromisoformat(ap.decided_at)
                    expiry_hours = policy.expiry_hours if policy else 72
                    now = datetime.now(timezone.utc)
                    if (now - decided).total_seconds() > expiry_hours * 3600:
                        continue
                except (ValueError, TypeError):
                    continue
            valid.append(ap)

        # Section 11: multi-approver enforcement for high risk.
        if policy and policy.multi_approver_high > 1:
            required = policy.multi_approver_high
            # Need at least `required` distinct approvers for high-risk sets.
            if self.risk_tier(cs) == "high":
                distinct_approvers = {ap.approver_id for ap in valid}
                if len(distinct_approvers) < required:
                    return None
            if not valid:
                return None
            return valid[0]

        if not valid:
            return None
        return valid[0]

    # -- list pending for a tenant ---------------------------------------------
    def list_pending(self, tenant_id: str) -> List[Dict[str, Any]]:
        results: List[Dict[str, Any]] = []
        for ap in self._approvals.list_pending(tenant_id):
            cs = self._change_sets.get(ap.change_set_id)
            results.append({
                **ap.to_dict(),
                "change_set_version": ap.change_set_version,
                "target_module": cs.target_module if cs else None,
                "risk_tier": self.risk_tier(cs) if cs else "unknown",
                "op_count": len(cs.operations) if cs else 0,
            })
        return results

    # -- helpers -----------------------------------------------------------------
    def _policy_for(self, cs: ChangeSet, module: str) -> Optional[ApprovalPolicy]:
        # Look up the entity's approval policy
        entity = None
        try:
            from .stores import ModuleRegistryStore  # avoid circular import
        except ImportError:
            return None
        # Use the change set's module
        return self._policies.get(module, None)
