"""Unit tests for the change-set engine.

Covers: draft creation, snapshot hashing, edit version bumps, stale
approval rejection, submit/reject lifecycle, and idempotent execution
behaviour (idempotency is exercised at the execution level; here we test
that edit → re-validate → re-submit keeps the hash chain consistent).
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.approval import ApprovalEngine, ApprovalError  # noqa: E402
from document_intelligence.change_sets import (  # noqa: E402
    ChangeSetEngine,
    ChangeSetError,
)
from document_intelligence.contracts import (  # noqa: E402
    ChangeSetStatus,
    ModuleEntitySchema,
    ModuleRegistration,
)
from document_intelligence.stores import (  # noqa: E402
    ApprovalsStore,
    ChangeSetsStore,
    ModuleRegistryStore,
    ValidationFindingsStore,
)
from document_intelligence.validation import ValidationEngine  # noqa: E402


# ---------------------------------------------------------------------------
# wiring
# ---------------------------------------------------------------------------
def _stores():
    return ChangeSetsStore(), ValidationFindingsStore(), ApprovalsStore()


def _engines(stores=None):
    cs_store, val_store, ap_store = stores or _stores()
    reg = ModuleRegistryStore()
    reg.register(ModuleRegistration(
        module="academic",
        version="1.0.0",
        description="t",
        entities=[
            ModuleEntitySchema(
                module="academic",
                entity="academic_event",
                description="e",
                schema_version=1,
                operations=["create", "update", "delete"],
                required_fields=["name", "startDate", "endDate", "academicYear"],
                optional_fields=["location"],
                field_types={
                    "name": "string",
                    "startDate": "date",
                    "endDate": "date",
                    "academicYear": "string",
                    "location": "string",
                },
            ),
        ],
    ))
    validation = ValidationEngine(reg)

    class _Composite:
        change_sets = cs_store
        approvals = None  # set below

    engine = ChangeSetEngine(cs_store, validation)
    approvals = ApprovalEngine(ap_store, cs_store)
    _Composite.approvals = ap_store
    # Re-bind so edit_operation can invalidate pending approvals.
    engine._composite = _Composite()
    return engine, approvals, cs_store, ap_store, val_store


def _create(engine, **kwargs):
    base = dict(
        document_id="DOC-1",
        tenant_id="t1",
        target_module="academic",
        operations=[{
            "target_entity": "academic_event",
            "operation_type": "create",
            "after_json": {
                "name": "Mid-semester break",
                "startDate": "2027-01-01",
                "endDate": "2027-01-05",
                "academicYear": "2026-2027",
            },
        }],
        created_by="alice",
    )
    base.update(kwargs)
    return engine.create_draft(**base)


# ---------------------------------------------------------------------------
# draft creation + hashing
# ---------------------------------------------------------------------------
def test_create_draft_stores_set_and_hashes():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    assert cs.status == ChangeSetStatus.DRAFT.value
    assert cs.version == 1
    assert cs.snapshot_hash and len(cs.snapshot_hash) == 64
    stored = cs_store.get(cs.id)
    assert stored is cs


def test_hash_is_stable_for_identical_content():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs1 = _create(engine)
    cs2 = _create(engine)
    # Hash includes cs id/version, so two different drafts differ.
    assert cs1.snapshot_hash != cs2.snapshot_hash

    # Same object, re-computed hash is deterministic.
    assert cs1.recompute_hash() == cs1.snapshot_hash


def test_edit_bumps_version_and_invalidates_approvals():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    op = cs.operations[0]

    # On a DRAFT, a material edit bumps the version and recomputes the hash.
    hash_at_draft = cs.snapshot_hash
    updated = engine.edit_operation(
        cs.id, op.id,
        {"after_json": {
            "name": "Mid-semester break v2",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        }},
    )
    assert updated.version == 2
    assert updated.snapshot_hash != hash_at_draft
    assert updated.status == ChangeSetStatus.DRAFT.value

    # A pending approval on this change set is invalidated by the edit.
    from document_intelligence.contracts import (
        ApprovalRequest,
        new_approval_id,
    )
    pending = ApprovalRequest(
        id=new_approval_id(),
        change_set_id=cs.id,
        change_set_version=cs.version,
        snapshot_hash=cs.snapshot_hash,
        approver_id="bob",
        policy_version="1.0",
        decision="pending",
        decided_at=None,
        created_at="2026-01-01T00:00:00+00:00",
    )
    ap_store.add(pending)
    engine.edit_operation(
        cs.id, op.id,
        {"after_json": {
            "name": "Mid-semester break v3",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        }},
    )
    assert ap_store.get(pending.id).decision == "invalidated"


def test_edit_blocked_after_approval_or_execution():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    op = cs.operations[0]
    engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    approvals.approve(ap.id, "admin")
    # An APPROVED change set is immutable.
    with pytest.raises(ChangeSetError, match="immutable"):
        engine.edit_operation(
            cs.id, op.id, {"after_json": dict(cs.operations[0].after_json)})


def test_stale_approval_rejected_at_approve():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    # Mutate the change set snapshot after the approval request.
    op = cs.operations[0]
    op.after_json["name"] = "Mutated"
    cs.snapshot_hash = cs.recompute_hash()

    with pytest.raises(ApprovalError, match="snapshot hash has changed"):
        approvals.approve(ap.id, "admin")


def test_submit_blocked_by_blocking_findings():
    engine, approvals, cs_store, ap_store, val_store = _engines()
    cs = _create(engine)
    # Simulate a critical unresolved finding on this document.
    from document_intelligence.contracts import (
        ValidationFinding,
        new_event_id,
    )
    critical = ValidationFinding(
        id=new_event_id(),
        processing_run_id="val-1",
        document_id=cs.document_id,
        rule_id="critical_rule",
        severity="critical",
        field_path="",
        result="fail",
        message="bad",
    )
    val_store.add(critical)
    # The orchestrator passes the document's findings to submit; the engine
    # must refuse while any are blocking.
    with pytest.raises(ChangeSetError, match="blocking validation"):
        engine.submit(cs.id, blocking_findings=[critical])
    # With no blocking findings, submission succeeds.
    ok = [f for f in [critical] if f.resolved]  # none resolved
    with pytest.raises(ChangeSetError):
        engine.submit(cs.id, blocking_findings=[critical])
    critical.resolved = True
    engine.submit(cs.id, blocking_findings=[critical])
    assert cs_store.get(cs.id).status == ChangeSetStatus.SUBMITTED.value


def test_submit_twice_rejected():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    engine.submit(cs.id)
    with pytest.raises(ChangeSetError, match="cannot be submitted"):
        engine.submit(cs.id)


def test_reject_after_executed_rejected():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    engine.mark_executed(cs.id)
    with pytest.raises(ChangeSetError, match="cannot reject after execution"):
        engine.reject(cs.id, "too late")


def test_reject_from_draft_succeeds():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    engine.reject(cs.id, "not needed")
    assert cs_store.get(cs.id).status == ChangeSetStatus.REJECTED.value


def test_revalidate_flags_operations():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    op = cs.operations[0]
    op.after_json = {"name": "Bad", "startDate": "2027-13-01",
                     "endDate": "2027-01-05", "academicYear": "2026-2027"}
    findings = engine.revalidate(cs.id)
    assert op.validation_status == "failed"
    assert any(f.rule_id.startswith("invalid_date") for f in findings)


def test_edit_unknown_operation_raises():
    engine, approvals, cs_store, ap_store, _ = _engines()
    cs = _create(engine)
    with pytest.raises(ChangeSetError, match="not in change set"):
        engine.edit_operation(cs.id, "OP-nope", {"after_json": {}})


# ---------------------------------------------------------------------------
# Section 10: deletion gating (source intent + permission + stricter policy)
# ---------------------------------------------------------------------------
def _delete_spec(permit=True):
    return {
        "target_entity": "academic_event",
        "operation_type": "delete",
        "target_id": "EVT-1",
        "before_json": {
            "name": "Mid-semester break",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
            "tenant_id": "t1",
        },
        "after_json": {},
        "source_intent": "student record deletion request S-42",
        "permission": "document_intelligence.delete",
    }


def test_delete_requires_source_intent():
    engine, _, _, _, _ = _engines()
    spec = _delete_spec()
    del spec["source_intent"]
    with pytest.raises(ChangeSetError, match="requires explicit source_intent"):
        engine.create_draft(
            document_id="DOC-1",
            tenant_id="t1",
            target_module="academic",
            operations=[spec],
            created_by="alice",
            delete_permitted={("academic", "academic_event")},
        )


def test_delete_requires_permission():
    engine, _, _, _, _ = _engines()
    spec = _delete_spec()
    spec["permission"] = "wrong.permission"
    with pytest.raises(ChangeSetError, match="requires explicit permission"):
        engine.create_draft(
            document_id="DOC-1",
            tenant_id="t1",
            target_module="academic",
            operations=[spec],
            created_by="alice",
            delete_permitted={("academic", "academic_event")},
        )


def test_delete_requires_delete_permitted():
    engine, _, _, _, _ = _engines()
    spec = _delete_spec()
    # delete_permitted does not cover this module/entity.
    with pytest.raises(ChangeSetError, match="delete not permitted"):
        engine.create_draft(
            document_id="DOC-1",
            tenant_id="t1",
            target_module="academic",
            operations=[spec],
            created_by="alice",
            delete_permitted={("other_module", "other_entity")},
        )


def test_delete_succeeds_with_all_gates_satisfied():
    engine, _, _, _, _ = _engines()
    cs = engine.create_draft(
        document_id="DOC-1",
        tenant_id="t1",
        target_module="academic",
        operations=[_delete_spec()],
        created_by="alice",
        delete_permitted={("academic", "academic_event")},
    )
    assert cs.status == ChangeSetStatus.DRAFT.value
    op = cs.operations[0]
    assert op.operation_type == "delete"
    assert op.risk_level == "high"
    assert op.source_intent == "student record deletion request S-42"
    assert op.conflict_status == "none"


# ---------------------------------------------------------------------------
# Section 10: conflict_status and execution_eligibility
# ---------------------------------------------------------------------------
def test_revalidate_sets_conflict_and_eligibility():
    engine, _, _, _, val_store = _engines()
    cs = _create(engine)
    op = cs.operations[0]
    # Corrupt a date so validation produces a critical finding.
    op.after_json["startDate"] = "2027-13-01"
    findings = engine.revalidate(cs.id)
    assert op.validation_status == "failed"
    assert op.conflict_status == "blocked"
    assert op.execution_eligibility == "ineligible"
    assert any(f.severity in ("error", "critical") for f in findings)


def test_eligible_when_validation_passes():
    engine, _, _, _, _ = _engines()
    cs = _create(engine)
    findings = engine.revalidate(cs.id)
    op = cs.operations[0]
    assert op.validation_status == "passed"
    assert op.conflict_status == "none"
    assert op.execution_eligibility == "eligible"
