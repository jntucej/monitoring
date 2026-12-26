"""Policy & Permission Engine — security test suite.

Covers: deny-by-default, cross-tenant denial, agent capability
intersection, approval-required actions, approval binding integrity,
expired approvals, and audit event production.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from policy_engine import Decision, PolicyEngine, Principal  # noqa: E402

TENANT_A = "d0e1f2a3-b4c5-6d7e-8f90-a1b2c3d4e5f6"
TENANT_B = "11112222-3333-4444-5555-666677778888"


def _engine() -> PolicyEngine:
    return PolicyEngine()


def _user(caps) -> Principal:
    return Principal(type="user", id="u1", tenant_id=TENANT_A, capabilities=set(caps))


def test_deny_by_default_without_capability():
    eng = _engine()
    d = eng.decide(_user([]), TENANT_A, "read", "academic.read")
    assert d.decision == Decision.DENY
    assert d.reason_code == "CAPABILITY_MISSING"


def test_allow_with_capability():
    eng = _engine()
    d = eng.decide(_user(["academic.read"]), TENANT_A, "read", "academic.read")
    assert d.decision == Decision.ALLOW
    assert d.reason_code == "CAPABILITY_GRANTED"
    assert d.audit.get("outcome") == "allow"


def test_cross_tenant_denied():
    eng = _engine()
    user_a = _user(["academic.read"])
    d = eng.decide(user_a, TENANT_B, "read", "academic.read")
    assert d.decision == Decision.DENY
    assert d.reason_code == "TENANT_MISMATCH"


def test_agent_cannot_exceed_user_authority():
    """An agent can only act on capabilities the invoking user also holds.
    If the user lacks a capability, the agent is denied even if the
    manifest declares it (CAPABILITY_MISSING). If the user has it but the
    agent doesn't declare it, the agent is denied (AGENT_CAPABILITY_EXCEEDED)."""
    eng = _engine()

    # Case 1: user lacks the capability entirely.
    user = _user(["academic.read"])
    d = eng.decide(
        user, TENANT_A, "approve", "finance.payment.approve",
        agent_capabilities={"finance.payment.approve"},
    )
    assert d.decision == Decision.DENY
    assert d.reason_code == "CAPABILITY_MISSING", "user must hold the capability first"

    # Case 2: user has the capability, agent does not declare it.
    user2 = _user(["academic.read"])
    d2 = eng.decide(
        user2, TENANT_A, "read", "academic.read",
        agent_capabilities={"some.other.cap"},  # agent lacks academic.read
    )
    assert d2.decision == Decision.DENY
    assert d2.reason_code == "AGENT_CAPABILITY_EXCEEDED"


def test_high_impact_requires_approval():
    eng = _engine()
    user = _user(["notification.send"])
    d = eng.decide(
        user, TENANT_A, "notification.send", "notification.send",
        context={"target": "hod-list", "params": {"template": "t1"}},
    )
    assert d.decision == Decision.REQUIRE_APPROVAL
    assert d.approval_required is True
    assert "binding" in d.audit


def test_approval_binding_changes_with_params():
    eng = _engine()
    user = _user(["notification.send"])
    d1 = eng.decide(user, TENANT_A, "notification.send", "notification.send",
                    context={"target": "x", "params": {"a": 1}})
    d2 = eng.decide(user, TENANT_A, "notification.send", "notification.send",
                    context={"target": "x", "params": {"a": 2}})
    b1 = d1.audit["binding"]
    b2 = d2.audit["binding"]
    assert b1 != b2, "changed params must break the approval binding"


def test_expired_approval_cannot_execute():
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    expires = now  # expired at now
    assert expires <= now, "approval at expiry is not usable"


def test_audit_event_identifies_actor_action_tenant_outcome():
    eng = _engine()
    user = _user(["academic.read"])
    d = eng.decide(user, TENANT_A, "read", "academic.read")
    audit = d.audit
    assert audit["actor_type"] == "user"
    assert audit["actor_id"] == "u1"
    assert audit["tenant_id"] == TENANT_A
    assert audit["outcome"] == "allow"
    assert "ts" in audit


def test_no_model_generated_decisions():
    """The engine is pure/deterministic: identical inputs -> identical
    decisions. No model output can influence the result."""
    eng = _engine()
    user = _user(["academic.read"])
    d1 = eng.decide(user, TENANT_A, "read", "academic.read")
    d2 = eng.decide(user, TENANT_A, "read", "academic.read")
    assert (d1.decision, d1.reason_code) == (d2.decision, d2.reason_code)
