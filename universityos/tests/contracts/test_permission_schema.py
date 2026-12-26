"""L0-08: permission decisions are represented consistently.

The permission schema is a `oneOf` of a Request and a Decision.
All three decision values (allow / deny / require_approval) must be
representable, and each decision carries a stable machine-readable reason.
"""
import copy
import uuid

from conftest_helpers import load_example, make_validator, validate_example

TENANT = "d0e1f2a3-b4c5-6d7e-8f90-a1b2c3d4e5f6"


def _request() -> dict:
    return {
        "kind": "request",
        "tenant_id": TENANT,
        "principal": {"type": "user", "id": "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d"},
        "resource": {"type": "academic_record", "id": "2b3c4d5e-6f7a-8b9c-0d1e-2f3a4b5c6d7e"},
        "action": "read",
        "capability": "academic.read",
        "context": {"purpose": "student_query"},
    }


def _decision(decision: str) -> dict:
    return {
        "kind": "decision",
        "decision": decision,
        "reason_code": "CAPABILITY_GRANTED" if decision == "allow" else "CAPABILITY_MISSING" if decision == "deny" else "APPROVAL_REQUIRED",
        "policy_version": "1.0",
        "approval_required": decision == "require_approval",
    }


def test_permission_request_example_validates():
    assert validate_example("permission.schema.json", "permission.request.example.json") == []


def test_permission_decision_example_validates():
    assert validate_example("permission.schema.json", "permission.decision.example.json") == []


def test_all_three_decision_values_representable():
    validator = make_validator("permission.schema.json")
    for decision in ("allow", "deny", "require_approval"):
        d = _decision(decision)
        errors = list(validator.iter_errors(d))
        assert errors == [], f"decision {decision!r} must validate: {errors}"


def test_decision_must_carry_reason_code_and_policy_version():
    validator = make_validator("permission.schema.json")
    d = _decision("allow")
    del d["reason_code"]
    assert list(validator.iter_errors(d))
    d2 = _decision("allow")
    del d2["policy_version"]
    assert list(validator.iter_errors(d2))


def test_unknown_decision_value_rejected():
    validator = make_validator("permission.schema.json")
    d = _decision("allow")
    d["decision"] = "maybe"
    assert list(validator.iter_errors(d))


def test_approval_binding_must_carry_expiry():
    """A require_approval decision's binding must carry bound_action_hash + expires_at."""
    validator = make_validator("permission.schema.json")
    d = _decision("require_approval")
    d["approval_binding"] = {"approval_id": str(uuid.uuid4()), "bound_action_hash": "sha256:x"}
    # missing expires_at -> must be rejected
    errors = list(validator.iter_errors(d))
    assert any("expires_at" in str(e) for e in errors)
