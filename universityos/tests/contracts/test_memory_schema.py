"""L0-09 / L0-10: memory contract.

- Institutional facts MUST carry source provenance (L0-09).
- Memory records are tenant-scoped; cross-tenant retrieval is impossible by design (L0-10).
- Expiration/retention are explicit.
"""
import copy

from conftest_helpers import load_example, make_validator, validate_example


def test_memory_example_validates():
    assert validate_example("memory.schema.json", "memory.example.json") == []


def test_institutional_fact_requires_provenance():
    """A memory record of type institutional_fact without source is rejected (L0-09)."""
    validator = make_validator("memory.schema.json")
    m = copy.deepcopy(load_example("memory.example.json"))
    m["type"] = "institutional_fact"
    del m["source"]
    errors = list(validator.iter_errors(m))
    assert any("source" in str(e) for e in errors)


def test_institutional_fact_with_provenance_is_valid():
    validator = make_validator("memory.schema.json")
    m = load_example("memory.example.json")
    assert m["type"] == "institutional_fact"
    assert "source" in m
    assert list(validator.iter_errors(m)) == []


def test_memory_missing_tenant_id_rejected():
    """Tenant-scoped memory record without tenant_id is rejected (L0-10 prerequisite)."""
    validator = make_validator("memory.schema.json")
    m = copy.deepcopy(load_example("memory.example.json"))
    m.pop("tenant_id")
    errors = list(validator.iter_errors(m))
    assert any("tenant_id" in str(e) for e in errors)


def test_memory_explicit_retention_field_present():
    """Every memory record must carry an explicit retention/expiration field (may be null)."""
    m = load_example("memory.example.json")
    assert "expires_at" in m, "expires_at must be present (null allowed) to make retention explicit"


def test_memory_unknown_type_rejected():
    validator = make_validator("memory.schema.json")
    m = copy.deepcopy(load_example("memory.example.json"))
    m["type"] = "totally_unknown_type"
    errors = list(validator.iter_errors(m))
    assert errors
