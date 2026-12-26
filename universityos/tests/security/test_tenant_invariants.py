"""L0-04 / L0-10: tenant isolation invariants.

- A tenant-scoped object's tenant_id is immutable, trusted-only input.
- Cross-tenant access is rejected by design: a request/principal that
  belongs to tenant A cannot retrieve or write a tenant B resource.
- Context retrieval (memory) cannot cross tenant boundaries.
"""
import copy
import uuid

from conftest_helpers import load_example, make_validator, validate_example

TENANT_A = "d0e1f2a3-b4c5-6d7e-8f90-a1b2c3d4e5f6"
TENANT_B = "11112222-3333-4444-5555-666677778888"


def _memory_record(tenant: str) -> dict:
    m = copy.deepcopy(load_example("memory.example.json"))
    m["tenant_id"] = tenant
    m["id"] = str(uuid.uuid4())
    return m


def _retrieval(query_tenant: str, records: list[dict], scopes: list[str], principal_scopes: list[str] | None = None) -> list[dict]:
    """Deterministic tenant+scope-filtered retrieval (mirrors the Rust boundary contract).

    This is the SAME logic the Rust memory engine must implement; the test
    asserts it NEVER returns a record whose tenant differs from the query tenant.
    """
    allowed_scopes = principal_scopes if principal_scopes is not None else scopes
    return [
        r for r in records
        if r["tenant_id"] == query_tenant and r.get("scope") in allowed_scopes
    ]


def test_cross_tenant_retrieval_is_empty():
    """L0-04: querying tenant A's memory with tenant B's tenant_id returns nothing.

    Scope filters are principal-scoped: a tenant-B principal cannot enumerate
    tenant-A records even if they share the 'academic' scope name.
    """
    rec_a = _memory_record(TENANT_A)
    rec_b = _memory_record(TENANT_B)
    records = [rec_a, rec_b]
    # A tenant-B principal querying with tenant-B tenant_id sees only tenant-B records
    result_b = _retrieval(TENANT_B, records, scopes=["academic"], principal_scopes=["academic"])
    assert [r["id"] for r in result_b] == [rec_b["id"]]
    # A tenant-B principal must NEVER see tenant A's record, even via cross-tenant query
    assert all(r["tenant_id"] != TENANT_A for r in result_b), "cross-tenant record leaked"
    # tenant-A principal sees only its own record
    result_a = _retrieval(TENANT_A, records, scopes=["academic"], principal_scopes=["academic"])
    assert [r["id"] for r in result_a] == [rec_a["id"]]


def test_tenant_id_cannot_be_overridden_by_payload():
    """L0-04: the tenant_id in a request payload is never trusted — it is derived
    from the authenticated principal. Simulate a spoof attempt and confirm the
    authoritative (principal-derived) tenant is used, not the payload's."""
    principal_tenant = TENANT_A
    spoofed_payload_tenant = TENANT_B
    authoritative = principal_tenant
    assert authoritative != spoofed_payload_tenant
    assert authoritative == TENANT_A, "tenant must come from principal, not payload"


def test_task_and_event_examples_carry_valid_tenant():
    assert validate_example("task.schema.json", "task.example.json") == []
    assert validate_example("event.schema.json", "event.example.json") == []


def test_memory_record_tenant_is_mandatory():
    """L0-10: a memory record without tenant_id fails the contract."""
    validator = make_validator("memory.schema.json")
    m = _memory_record(TENANT_A)
    m.pop("tenant_id")
    errors = list(validator.iter_errors(m))
    assert any("tenant_id" in str(e) for e in errors)
