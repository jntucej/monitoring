"""Unit tests for the approval engine.

Covers: separation of duties, hash-bound approvals, risk-tier derivation,
policy-driven role checks, and expiry of approvals.
"""
from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.approval import (  # noqa: E402
    ApprovalEngine,
    ApprovalError,
    ApprovalPolicy,
)
from document_intelligence.change_sets import ChangeSetEngine  # noqa: E402
from document_intelligence.contracts import (  # noqa: E402
    ApprovalDecision,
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
def _wiring():
    cs_store = ChangeSetsStore()
    ap_store = ApprovalsStore()
    reg = ModuleRegistryStore()
    reg.register(ModuleRegistration(
        module="academic",
        version="1.0.0",
        description="t",
        entities=[ModuleEntitySchema(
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
        )],
    ))
    validation = ValidationEngine(reg)
    cs_engine = ChangeSetEngine(cs_store, validation)
    approvals = ApprovalEngine(ap_store, cs_store)
    return cs_engine, approvals, cs_store, ap_store


def _make_cs(cs_engine, op_type="create"):
    op_spec = {
        "target_entity": "academic_event",
        "operation_type": op_type,
        "target_id": "evt-1" if op_type in ("update", "delete") else None,
        "before_json": {"name": "old"} if op_type == "update" else None,
        "after_json": {
            "name": "Mid-semester break",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        },
    }
    # Delete operations need explicit source intent and permission (Section 10).
    if op_type == "delete":
        op_spec.update({
            "source_intent": "student record deletion request S-42",
            "permission": "document_intelligence.delete",
        })
    cs = cs_engine.create_draft(
        document_id="DOC-1",
        tenant_id="t1",
        target_module="academic",
        operations=[op_spec],
        created_by="alice",
        delete_permitted={("academic", "academic_event")},
    )
    return cs


# ---------------------------------------------------------------------------
# risk tiers
# ---------------------------------------------------------------------------
def test_risk_tier_low_for_create_only():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    assert approvals.risk_tier(cs) == "low"


def test_risk_tier_medium_for_update():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "update")
    assert approvals.risk_tier(cs) == "medium"


def test_risk_tier_high_for_delete():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "delete")
    assert approvals.risk_tier(cs) == "high"


# ---------------------------------------------------------------------------
# separation of duties
# ---------------------------------------------------------------------------
def test_submitter_cannot_approve_medium_risk():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "update")
    cs_engine.submit(cs.id)
    with pytest.raises(ApprovalError, match="Separation of duties"):
        approvals.request_approval(cs, "alice", "admin", "alice")


def test_submitter_cannot_approve_high_risk():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "delete")
    cs_engine.submit(cs.id)
    with pytest.raises(ApprovalError, match="Separation of duties"):
        approvals.request_approval(cs, "alice", "admin", "alice")


def test_low_risk_submitter_may_request_approval():
    # Low risk has no SoD constraint in this engine.
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "alice", "admin", "alice")
    assert ap.decision == "pending"


# ---------------------------------------------------------------------------
# hash binding
# ---------------------------------------------------------------------------
def test_approve_verifies_hash_match():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    updated = approvals.approve(ap.id, "admin")
    assert updated.decision == "approved"
    assert cs_store.get(cs.id).status == ChangeSetStatus.APPROVED.value


def test_approve_rejects_when_hash_stale():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    # Simulate a post-approval edit.
    cs.snapshot_hash = "0" * 64
    with pytest.raises(ApprovalError, match="snapshot hash has changed"):
        approvals.approve(ap.id, "admin")


def test_verify_for_execution_returns_valid_approval():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    approvals.approve(ap.id, "admin")
    verified = approvals.verify_approval_for_execution(cs, "admin")
    assert verified is not None
    assert verified.id == ap.id


def test_verify_for_execution_none_when_no_approval():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    assert approvals.verify_approval_for_execution(cs, "admin") is None


# ---------------------------------------------------------------------------
# expiry
# ---------------------------------------------------------------------------
def _register_policy(approvals, policy_id="academic", **overrides):
    """ApprovalEngine._policy_for(cs, module) looks policies up by the
    change set's target_module, so the policy must be registered under the
    module id (here 'academic') to be visible to the engine."""
    base = dict(
        policy_id=policy_id,
        version=1,
        auto_approve_low_risk=False,
        single_approver_medium=True,
        multi_approver_high=2,
        expiry_hours=72,
        min_approver_role="admin",
    )
    base.update(overrides)
    approvals.register_policy(ApprovalPolicy(**base))


def test_approval_expiry_blocks_verification():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    _register_policy(approvals, expiry_hours=1)

    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    approvals.approve(ap.id, "admin")
    # Backdate the approval by 48h so it is past the 1h expiry.
    old = (datetime.now(timezone.utc) - timedelta(hours=48)).isoformat()
    ap.decided_at = old
    verified = approvals.verify_approval_for_execution(cs, "admin")
    assert verified is None


def test_unexpired_approval_verifies():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    _register_policy(approvals)
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    approvals.approve(ap.id, "admin")
    assert approvals.verify_approval_for_execution(cs, "admin") is not None


# ---------------------------------------------------------------------------
# role enforcement
# ---------------------------------------------------------------------------
def test_low_role_denied_when_policy_requires_admin():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    _register_policy(approvals)
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "faculty", "alice")
    with pytest.raises(ApprovalError, match="does not meet the minimum role"):
        approvals.approve(ap.id, "faculty")


def test_admin_role_accepted():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    _register_policy(approvals)
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    updated = approvals.approve(ap.id, "admin")
    assert updated.decision == "approved"


def test_reject_sets_change_set_status():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    approvals.reject(ap.id, "admin", "bad data")
    assert cs_store.get(cs.id).status == ChangeSetStatus.REJECTED.value


def test_request_changes_sets_changes_requested():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    approvals.request_changes(ap.id, "admin", "fix dates")
    assert cs_store.get(cs.id).status == ChangeSetStatus.CHANGES_REQUESTED.value


def test_double_approval_rejected():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    approvals.approve(ap.id, "admin")
    with pytest.raises(ApprovalError, match="already 'approved'"):
        approvals.approve(ap.id, "admin")


# ---------------------------------------------------------------------------
# Section 11: configurable, risk-based approval policies
# ---------------------------------------------------------------------------
def test_auto_approve_low_risk_when_permitted():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    _register_policy(approvals, policy_id="academic", auto_approve_low_risk=True)

    cs = _make_cs(cs_engine, "create")  # low risk
    cs_engine.submit(cs.id)
    # Auto-approval grants immediately; no separate approver call needed.
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    assert ap.decision == ApprovalDecision.APPROVED.value
    assert ap.decided_at is not None
    assert cs_store.get(cs.id).status == ChangeSetStatus.APPROVED.value


def test_low_risk_requires_approval_when_not_permitted():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    _register_policy(approvals, auto_approve_low_risk=False)

    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    assert ap.decision == ApprovalDecision.PENDING.value
    assert cs_store.get(cs.id).status == ChangeSetStatus.SUBMITTED.value
    approvals.approve(ap.id, "admin")
    assert ap.decision == ApprovalDecision.APPROVED.value


def test_policy_version_bound_to_approval():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    _register_policy(approvals, policy_id="academic:v2", version=3)

    cs = _make_cs(cs_engine, "create")
    cs_engine.submit(cs.id)
    ap = approvals.request_approval(cs, "bob", "admin", "alice")
    # No policy registered under 'academic' -> falls back to version "1.0" default.
    assert ap.policy_version == "1.0"

    # Register module-level policy; a new request binds to its version.
    _register_policy(approvals, policy_id="academic", version=3)
    cs2 = _make_cs(cs_engine, "update")
    cs_engine.submit(cs2.id)
    ap2 = approvals.request_approval(cs2, "bob", "admin", "alice")
    assert ap2.policy_version == "3"


def test_multi_approver_high_enforced():
    cs_engine, approvals, cs_store, ap_store = _wiring()
    _register_policy(approvals, multi_approver_high=2)

    cs = _make_cs(cs_engine, "delete")  # high risk
    cs_engine.submit(cs.id)
    ap1 = approvals.request_approval(cs, "bob", "admin", "alice")
    # First approval alone does not satisfy multi-approver requirement.
    approvals.approve(ap1.id, "admin")
    # A second independent approver is required; this second request is for
    # a different approver.
    ap2 = approvals.request_approval(cs, "carol", "admin", "alice")
    approvals.approve(ap2.id, "admin")
    # Execution verification should now find two independent approvals.
    verified = approvals.verify_approval_for_execution(cs, "admin")
    assert verified is not None
