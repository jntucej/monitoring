"""Change-set engine: immutable, versioned, hash-verified proposals.

A ChangeSet is the unit of execution. It is:
- Created as a DRAFT after validation.
- Submitted for approval (SUBMITTED). Once submitted, its
  `snapshot_hash` is frozen; any material edit creates a new version
  (DRAFT v2) and invalidates all approvals on the old version.
- Approved (APPROVED) by an authorized approver, binding the approval
  to the exact snapshot hash.
- Executed exactly once. Idempotency keys prevent duplicate execution.
- Marked EXECUTED / PARTIALLY_EXECUTED / EXECUTION_FAILED after
  the execution engine completes.

Hashing: `snapshot_hash` is a SHA-256 over a canonical JSON
serialization of the operations list. Any change to an operation's
target, type, before, or after data changes the hash and invalidates
all prior approvals.
"""
from __future__ import annotations

import json
import hashlib
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from .contracts import (
    ChangeSet,
    ChangeSetStatus,
    ProposedOperation,
    OperationType,
    new_change_set_id,
    new_operation_id,
)
from .stores import ChangeSetsStore, ValidationFindingsStore
from .validation import ValidationEngine, ValidationSeverity


class ChangeSetError(Exception):
    pass

# ---------------------------------------------------------------------------
# Deletion gating constants (Section 10: destructive delete restrictions)
# ---------------------------------------------------------------------------
_DELETE_PERMISSION = "document_intelligence.delete"


class ChangeSetEngine:
    """Creates, versions, and manages change-set lifecycle.

    Holds a reference to the composite DocumentIntelligenceStores so it
    can invalidate pending approvals when a change set is edited."""

    def __init__(
        self,
        stores: ChangeSetsStore,
        validation: ValidationEngine,
        composite: Optional[Any] = None,
    ) -> None:
        self._stores = stores
        self._validation = validation
        self._composite = composite  # DocumentIntelligenceStores or None

    @property
    def _approvals(self):
        if self._composite is not None:
            return self._composite.approvals
        return None

    # ------------------------------------------------------------------
    # Create a draft change set from proposed operations
    # ------------------------------------------------------------------
    def create_draft(
        self,
        document_id: str,
        tenant_id: str,
        target_module: str,
        operations: List[Dict[str, Any]],
        created_by: str,
        correlation_id: str = "",
        # Optional deletion permissions: a set of (module, entity) the caller
        # is allowed to delete. Required for delete operations.
        delete_permitted: Optional[set[tuple[str, str]]] = None,
        # Optional explicit source intent for destructive operations.
        default_source_intent: Optional[str] = None,
    ) -> ChangeSet:
        """Create a new draft change set.

        `operations` is a list of dicts:
            {
              "target_entity": str,
              "operation_type": "create" | "update" | "delete",
              "target_id": str | None,
              "before_json": dict | None,
              "after_json": dict,
              "evidence_refs": [str],
              # Delete-specific: explicit source intent for the deletion.
              "source_intent": str | None,
              # Delete-specific: permission granted for this deletion.
              "permission": str | None,
            }
        Raises ChangeSetError if the module has no registered entity
        matching the target_entity, or if a delete lacks required source
        intent / permission."""
        delete_permitted = delete_permitted or set()
        ops: List[ProposedOperation] = []
        cs_id = new_change_set_id()
        for spec in operations:
            entity = spec.get("target_entity", "")
            op_type = spec.get("operation_type", "create")

            # Section 10: deletion gating — delete requires explicit source
            # intent, permission, and a stricter approval policy.
            if op_type == "delete":
                source_intent = spec.get("source_intent") or default_source_intent
                if not source_intent:
                    raise ChangeSetError(
                        f"delete operation for entity '{entity}' requires "
                        "explicit source_intent"
                    )
                permission = spec.get("permission")
                if permission != _DELETE_PERMISSION:
                    raise ChangeSetError(
                        f"delete operation for entity '{entity}' requires "
                        f"explicit permission '{_DELETE_PERMISSION}'"
                    )
                if (target_module, entity) not in delete_permitted:
                    raise ChangeSetError(
                        f"delete not permitted for module '{target_module}' "
                        f"entity '{entity}'"
                    )

            op = ProposedOperation(
                id=new_operation_id(),
                change_set_id=cs_id,
                target_module=target_module,
                target_entity=entity,
                operation_type=op_type,
                target_id=spec.get("target_id"),
                before_json=spec.get("before_json"),
                after_json=spec.get("after_json", {}),
                evidence_refs=spec.get("evidence_refs", []),
                risk_level=_assess_risk(op_type),
                source_intent=spec.get("source_intent") or default_source_intent,
            )
            ops.append(op)

        cs = ChangeSet(
            id=cs_id,
            document_id=document_id,
            tenant_id=tenant_id,
            target_module=target_module,
            version=1,
            status=ChangeSetStatus.DRAFT.value,
            operations=ops,
            snapshot_hash="",  # computed on submit
            created_by=created_by,
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        cs.snapshot_hash = cs.recompute_hash()
        self._stores.add(cs)
        return cs

    # ------------------------------------------------------------------
    # Edit an operation (DRAFT, CHANGES_REQUESTED, or SUBMITTED with no
    # granted approval — a material edit bumps the version and invalidates
    # pending approvals bound to the old snapshot hash)
    # ------------------------------------------------------------------
    def edit_operation(
        self,
        cs_id: str,
        operation_id: str,
        updates: Dict[str, Any],
    ) -> ChangeSet:
        cs = self._stores.get(cs_id)
        if cs is None:
            raise ChangeSetError(f"change set not found: {cs_id}")
        if cs.status in (
            ChangeSetStatus.APPROVED.value,
            ChangeSetStatus.EXECUTED.value,
            ChangeSetStatus.PARTIALLY_EXECUTED.value,
        ):
            raise ChangeSetError(
                f"change set {cs_id} is in status '{cs.status}'; "
                "an approved or executed change set is immutable. "
                "Create a new change set for further changes."
            )
        # SUBMITTED change sets may be edited only while no approval has
        # been granted; the edit bumps the version, so all pending approvals
        # (bound to the old snapshot hash) are invalidated.
        if cs.status == ChangeSetStatus.SUBMITTED.value and self._approvals:
            if any(a.decision == "approved"
                   for a in self._approvals.list_for_change_set(cs_id)):
                raise ChangeSetError(
                    f"change set {cs_id} has a granted approval; it is "
                    "immutable. Create a new change set instead."
                )
        op = next((o for o in cs.operations if o.id == operation_id), None)
        if op is None:
            raise ChangeSetError(
                f"operation {operation_id} not in change set {cs_id}"
            )
        # Apply allowed field updates
        if "after_json" in updates:
            op.after_json = updates["after_json"]
        if "before_json" in updates:
            op.before_json = updates["before_json"]
        if "evidence_refs" in updates:
            op.evidence_refs = updates["evidence_refs"]
        # source_intent can be corrected on a draft (material correction)
        if "source_intent" in updates:
            op.source_intent = updates["source_intent"]
        # Material edit → bump version, recompute hash, invalidate approvals
        cs.version += 1
        cs.snapshot_hash = cs.recompute_hash()
        cs.status = ChangeSetStatus.DRAFT.value
        # Invalidate any pending approvals on this change set
        if self._approvals is not None:
            for approval in self._approvals.list_for_change_set(cs_id):
                if approval.decision == "pending":
                    approval.decision = "invalidated"
        return cs

    # ------------------------------------------------------------------
    # Conflict status & execution eligibility
    # ------------------------------------------------------------------
    def _compute_conflict_and_eligibility(
        self,
        cs: ChangeSet,
        findings: List[Any],
    ) -> None:
        """Section 10: derive per-operation conflict_status and
        execution_eligibility from validation findings + deletion gating.

        conflict_status: "none" | "conflict" | "resolved" | "blocked"
        execution_eligibility: "pending" | "eligible" | "ineligible"
        """
        for op in cs.operations:
            op_blocked = False
            for f in findings:
                if f.severity in ("critical", "error"):
                    # Treat findings touching this operation's target as a conflict.
                    if f.field_path == "" or _field_belongs_to_op(f.field_path, op):
                        op_blocked = True
            op.conflict_status = "blocked" if op_blocked else "none"
            # Execution eligible only when validation passed and not blocked.
            op.execution_eligibility = (
                "ineligible" if op_blocked else "eligible"
            )
            if op.validation_status == "failed":
                op.execution_eligibility = "ineligible"

    # ------------------------------------------------------------------
    # Re-validate a change set
    # ------------------------------------------------------------------
    def revalidate(
        self,
        cs_id: str,
        existing_records: Optional[Dict[str, Any]] = None,
        user: Optional[Dict[str, Any]] = None,
    ) -> List[Any]:
        cs = self._stores.get(cs_id)
        if cs is None:
            raise ChangeSetError(f"change set not found: {cs_id}")
        findings = self._validation.validate_change_set(
            cs, existing_records, user=user)
        # Update validation status on each operation
        for op in cs.operations:
            blocking = [
                f for f in findings
                if f.severity in ("critical", "error")
                and (
                    f.field_path == ""
                    or f.field_path.lstrip(".").split(",")[0] in (op.after_json or {})
                )
            ]
            op.validation_status = "failed" if blocking else "passed"
        # Section 10: derive conflict_status and execution_eligibility.
        self._compute_conflict_and_eligibility(cs, findings)
        return findings

    # ------------------------------------------------------------------
    # Submit for approval
    # ------------------------------------------------------------------
    def submit(
        self,
        cs_id: str,
        blocking_findings: Optional[List[Any]] = None,
    ) -> ChangeSet:
        cs = self._stores.get(cs_id)
        if cs is None:
            raise ChangeSetError(f"change set not found: {cs_id}")
        if cs.status not in (
            ChangeSetStatus.DRAFT.value,
            ChangeSetStatus.CHANGES_REQUESTED.value,
        ):
            raise ChangeSetError(
                f"change set {cs_id} cannot be submitted from status "
                f"'{cs.status}'"
            )
        # Check for blocking findings before allowing submission.
        # The orchestrator passes the relevant findings list here to avoid
        # coupling ChangeSetEngine to ValidationFindingsStore.
        if blocking_findings is None:
            # No findings passed — allow submission (orchestrator will
            # gate this separately when findings are available)
            pass
        else:
            blocking = [
                f for f in blocking_findings
                if f.severity in ("critical", "error") and not f.resolved
            ]
            if blocking:
                raise ChangeSetError(
                    f"change set {cs_id} has {len(blocking)} blocking validation "
                    "finding(s); resolve them before submitting for approval"
                )
        cs.status = ChangeSetStatus.SUBMITTED.value
        cs.submitted_at = datetime.now(timezone.utc).isoformat()
        # Recompute hash at submission time (final)
        cs.snapshot_hash = cs.recompute_hash()
        return cs

    # ------------------------------------------------------------------
    # Reject a change set
    # ------------------------------------------------------------------
    def reject(self, cs_id: str, reason: str = "") -> ChangeSet:
        cs = self._stores.get(cs_id)
        if cs is None:
            raise ChangeSetError(f"change set not found: {cs_id}")
        if cs.status in (
            ChangeSetStatus.EXECUTED.value,
            ChangeSetStatus.PARTIALLY_EXECUTED.value,
        ):
            raise ChangeSetError(
                f"change set {cs_id} is already in status '{cs.status}'; "
                "cannot reject after execution"
            )
        cs.status = ChangeSetStatus.REJECTED.value
        return cs

    # ------------------------------------------------------------------
    # Mark executed
    # ------------------------------------------------------------------
    def mark_executed(self, cs_id: str, partial: bool = False) -> ChangeSet:
        cs = self._stores.get(cs_id)
        if cs is None:
            raise ChangeSetError(f"change set not found: {cs_id}")
        cs.status = (
            ChangeSetStatus.PARTIALLY_EXECUTED.value
            if partial
            else ChangeSetStatus.EXECUTED.value
        )
        return cs

    # ------------------------------------------------------------------
    # Diff: before/after for UI preview
    # ------------------------------------------------------------------
    @staticmethod
    def diff(op: ProposedOperation) -> Dict[str, Any]:
        before = op.before_json or {}
        after = op.after_json or {}
        changed: Dict[str, Dict[str, Any]] = {}
        for key in set(list(before.keys()) + list(after.keys())):
            bv = before.get(key)
            av = after.get(key)
            if bv != av:
                changed[key] = {"before": bv, "after": av}
        added = {k: v for k, v in after.items() if k not in before}
        removed = {k: v for k, v in before.items() if k not in after}
        return {
            "operation_id": op.id,
            "target_entity": op.target_entity,
            "operation_type": op.operation_type,
            "target_id": op.target_id,
            "changed_fields": changed,
            "added_fields": added,
            "removed_fields": removed,
            "risk_level": op.risk_level,
            "evidence_refs": op.evidence_refs,
        }


def _assess_risk(operation_type: str) -> str:
    """Deletion is always high risk; updates are medium; creates are low."""
    if operation_type == "delete":
        return "high"
    if operation_type == "update":
        return "medium"
    return "low"


def _field_belongs_to_op(field_path: str, op: ProposedOperation) -> bool:
    """Return True if a validation finding's field path refers to this op."""
    if not field_path:
        return False
    target = field_path.lstrip(".")
    # Split on comma (multi-field paths use comma) and take the first field.
    first = target.split(",")[0]
    after = op.after_json or {}
    return first in after
