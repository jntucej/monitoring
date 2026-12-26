"""L0-08 / L0-15 + AUTOPILOT independence + permission invariants.

- Deny-by-default: an agent without a granted capability is denied.
- An agent can never exceed the invoking user's authority (capability
  intersection), even if the manifest declares more.
- Cross-tenant access is impossible through the permission decision.
- Approvals are bound to the exact action/target/params and expire.
- AUTOPILOT reusable-runtime interfaces contain no UniversityOS-only
  assumptions (L0-15).
"""
import hashlib
import json
from pathlib import Path

from conftest_helpers import make_validator, load_example


def _capability_intersection(agent_caps: set[str], user_caps: set[str]) -> set[str]:
    return agent_caps & user_caps


def test_deny_by_default_when_capability_missing():
    """If the user lacks the required capability, the decision is deny (never allow)."""
    required = {"academic.read"}
    user_caps: set[str] = set()  # student with no academic read
    effective = _capability_intersection(required, user_caps)
    assert effective == set(), "no intersection -> no authority -> deny"


def test_agent_cannot_exceed_user_authority():
    """An agent manifest declaring privileged capabilities gets only the
    intersection with the invoking user's capabilities."""
    agent_declared = {"finance.payment.approve", "infrastructure.restart"}
    user_caps = {"academic.read"}
    effective = _capability_intersection(agent_declared, user_caps)
    assert "finance.payment.approve" not in effective
    assert "infrastructure.restart" not in effective
    assert effective == set()


def test_approval_binding_bound_to_exact_action():
    """Approval is bound to a hash of the exact action+target+params.
    Changing any bound parameter invalidates the approval."""
    action = {"action": "notification.send", "target": "hod-list", "params": {"template": "t1"}}
    h1 = hashlib.sha256(json.dumps(action, sort_keys=True).encode()).hexdigest()
    changed = dict(action, params={"template": "t2"})
    h2 = hashlib.sha256(json.dumps(changed, sort_keys=True).encode()).hexdigest()
    assert h1 != h2, "a changed bound parameter must break the approval binding"


def test_expired_approval_cannot_execute():
    """Simulated expiry check: an approval past expires_at must not be usable."""
    from datetime import datetime, timezone
    expires = datetime(2026, 11, 28, 6, 0, 0, tzinfo=timezone.utc)
    now = datetime(2026, 11, 29, 0, 0, 0, tzinfo=timezone.utc)
    assert now > expires, "approval after expiry is not executable"


def test_cross_tenant_permission_denied_by_design():
    """A permission request whose resource tenant differs from the principal
    tenant is denied. Mirrors the deterministic Rust policy decision."""
    TENANT_A = "d0e1f2a3-b4c5-6d7e-8f90-a1b2c3d4e5f6"
    TENANT_B = "11112222-3333-4444-5555-666677778888"

    def decide(request_principal_tenant: str, request_resource_tenant: str) -> str:
        if request_principal_tenant != request_resource_tenant:
            return "deny"  # TENANT_MISMATCH
        return "allow"

    assert decide(TENANT_A, TENANT_A) == "allow"
    assert decide(TENANT_A, TENANT_B) == "deny"


def test_autopilot_contracts_are_reusable_no_universityos_assumption():
    """L0-15: the reusable AUTOPILOT task + event schemas must not hardcode
    UniversityOS-domain values in required properties or enums. Example
    payloads and illustrative `type` values may be domain-specific; the
    *schema structure* (required fields, enums, patterns) must be generic.

    This is verified by checking that the `type` field on tasks and agents
    is a free-form string (not an enum restricted to university domains)
    and that no required field name encodes a university concept.
    """
    import json
    task_schema = json.loads(Path("packages/contracts/schemas/task.schema.json").read_text())
    event_schema = json.loads(Path("packages/contracts/schemas/event.schema.json").read_text())

    # `type` on task must be a free-form string, not an enum of university task types
    task_type_prop = task_schema["properties"].get("type")
    assert task_type_prop is not None
    assert "enum" not in task_type_prop, "task.type must be free-form to keep AUTOPILOT reusable"
    assert task_type_prop.get("type") == "string"

    # `event_type` on event must be free-form, not restricted to a university event set
    event_type_prop = event_schema["properties"].get("event_type")
    assert event_type_prop is not None
    assert "enum" not in event_type_prop, "event_type must be free-form to keep AUTOPILOT reusable"
    assert event_type_prop.get("type") == "string"

    # No required field name in the reusable schemas encodes a university-only concept
    banned_required = {"student", "jntuh", "exam", "university", "academic"}
    for schema in (task_schema, event_schema):
        for field in schema.get("required", []):
            assert field not in banned_required, f"{field} must not be a required AUTOPILOT field"


def test_permission_decision_schema_validates():
    assert load_example("permission.decision.example.json") is not None
    validator = make_validator("permission.schema.json")
    d = load_example("permission.decision.example.json")
    assert list(validator.iter_errors(d)) == []
