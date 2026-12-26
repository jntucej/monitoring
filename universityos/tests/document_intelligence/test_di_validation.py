"""Unit tests for the deterministic validation engine.

Covers: date checks, enum checks, missing required fields, unknown fields,
unregistered entities, delete without target, duplicate detection, and
academic-year matching. No LLM involved.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.contracts import (  # noqa: E402
    ChangeSet,
    ChangeSetStatus,
    ModuleEntitySchema,
    ModuleRegistration,
    ProposedOperation,
    new_change_set_id,
    new_operation_id,
)
from document_intelligence.stores import ModuleRegistryStore  # noqa: E402
from document_intelligence.validation import (  # noqa: E402
    ValidationEngine,
    academic_year_matches,
    date_order_valid,
    is_valid_iso_date,
)


# ---------------------------------------------------------------------------
# fixtures
# ---------------------------------------------------------------------------
def _registry() -> ModuleRegistryStore:
    reg = ModuleRegistryStore()
    reg.register(ModuleRegistration(
        module="academic",
        version="1.0.0",
        description="test",
        entities=[
            ModuleEntitySchema(
                module="academic",
                entity="academic_event",
                description="event",
                schema_version=1,
                operations=["create", "update", "delete"],
                required_fields=["name", "startDate", "endDate", "academicYear"],
                optional_fields=["location", "category"],
                field_types={
                    "name": "string",
                    "startDate": "date",
                    "endDate": "date",
                    "academicYear": "string",
                    "location": "string",
                    "category": "enum",
                },
                enum_values={"category": ["exam", "holiday", "semester", "event"]},
                relationships={"academic_year_events": ["students.student_profile"]},
                required_permissions=["academic.events.write"],
            ),
            ModuleEntitySchema(
                module="academic",
                entity="semester",
                description="semester",
                schema_version=1,
                operations=["create", "update"],
                required_fields=["name", "academicYear", "startDate", "endDate"],
                optional_fields=["code"],
                field_types={
                    "name": "string",
                    "academicYear": "string",
                    "startDate": "date",
                    "endDate": "date",
                    "code": "string",
                },
            ),
        ],
    ))
    return reg


def _cs(ops) -> ChangeSet:
    cs_id = new_change_set_id()
    ops = [
        op if isinstance(op, ProposedOperation) else ProposedOperation(
            id=new_operation_id(),
            change_set_id=cs_id,
            target_module="academic",
            target_entity=op.get("target_entity", "academic_event"),
            operation_type=op.get("operation_type", "create"),
            target_id=op.get("target_id"),
            before_json=op.get("before_json"),
            after_json=op.get("after_json", {}),
            evidence_refs=op.get("evidence_refs", []),
        )
        for op in ops
    ]
    return ChangeSet(
        id=cs_id,
        document_id="DOC-test",
        tenant_id="t1",
        target_module="academic",
        version=1,
        status=ChangeSetStatus.DRAFT.value,
        operations=ops,
        snapshot_hash="",
        created_by="tester",
        created_at="2026-01-01T00:00:00+00:00",
    )


def _engine() -> ValidationEngine:
    return ValidationEngine(_registry())


# ---------------------------------------------------------------------------
# date helpers
# ---------------------------------------------------------------------------
def test_is_valid_iso_date():
    assert is_valid_iso_date("2027-03-15")
    assert not is_valid_iso_date("2027-13-01")
    assert not is_valid_iso_date("not-a-date")
    assert not is_valid_iso_date(20270315)


def test_date_order_valid():
    assert date_order_valid("2027-01-01", "2027-12-31")
    assert not date_order_valid("2027-06-01", "2027-01-01")


def test_academic_year_matches():
    assert academic_year_matches("2027-2028", "2027-08-01", "2028-07-15")
    assert not academic_year_matches("2027-2028", "2026-01-01", "2027-01-01")


# ---------------------------------------------------------------------------
# validation engine rules
# ---------------------------------------------------------------------------
def test_valid_create_has_no_blocking_findings():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Mid-semester break",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        },
    }])
    findings = engine.validate_change_set(cs)
    blocking = [f for f in findings if f.severity in ("error", "critical")]
    assert not blocking, [f.message for f in blocking]


def test_invalid_date_produces_error():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Bad event",
            "startDate": "2027-13-40",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        },
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id.startswith("invalid_date") for f in findings)


def test_reversed_date_order_produces_error():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Reversed",
            "startDate": "2027-06-01",
            "endDate": "2027-01-01",
            "academicYear": "2027-2028",
        },
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id == "date_order" for f in findings)


def test_academic_year_mismatch_produces_error():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Wrong year",
            "startDate": "2027-09-01",
            "endDate": "2028-01-10",
            "academicYear": "2020-2021",
        },
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id == "academic_year_mismatch" for f in findings)


def test_enum_value_rejected():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Event",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
            "category": "not_a_valid_category",
        },
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id == "enum_value_invalid:category" for f in findings)


def test_valid_enum_accepted():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Exam",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
            "category": "exam",
        },
    }])
    findings = engine.validate_change_set(cs)
    assert not [f for f in findings if f.rule_id.startswith("enum_value_invalid")]


def test_missing_required_field_in_create():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "Incomplete"},
    }])
    findings = engine.validate_change_set(cs)
    rules = {f.rule_id for f in findings}
    assert "required_field_missing:startDate" in rules
    assert "required_field_missing:endDate" in rules
    assert "required_field_missing:academicYear" in rules


def test_unknown_field_detected():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Event",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
            "inventedField": "x",
        },
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id == "unknown_field:inventedField" for f in findings)


def test_type_mismatch_detected():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": 123,  # must be string
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        },
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id == "type_mismatch:name" for f in findings)


def test_unregistered_entity_critical():
    engine = _engine()
    cs = _cs([{
        "target_entity": "bogus_entity",
        "operation_type": "create",
        "after_json": {},
    }])
    findings = engine.validate_change_set(cs)
    assert any(
        f.rule_id == "entity_not_registered" and f.severity == "critical"
        for f in findings
    )


def test_delete_without_target_is_critical():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "delete",
        "target_id": None,
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id == "delete_missing_target" for f in findings)


def test_delete_target_not_found_warns():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "delete",
        "target_id": "evt-999",
    }])
    findings = engine.validate_change_set(cs, existing_records={"evt-1": {}})
    assert any(
        f.rule_id == "delete_target_not_found" and f.result == "warn"
        for f in findings
    )


def test_duplicate_create_warns():
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Mid-semester break",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        },
    }])
    existing = {
        "evt-1": {
            "name": "Mid-semester break",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
        }
    }
    findings = engine.validate_change_set(cs, existing_records=existing)
    assert any(f.rule_id == "duplicate_record" for f in findings)


def test_operation_not_permitted_for_entity():
    # semester does not allow delete in this fixture
    engine = _engine()
    cs = _cs([{
        "target_entity": "semester",
        "operation_type": "delete",
        "target_id": "s1",
    }])
    findings = engine.validate_change_set(cs)
    assert any(
        f.rule_id.startswith("operation_not_permitted") for f in findings
    )


# ---------------------------------------------------------------------------
# New deterministic validation rules
# ---------------------------------------------------------------------------

def _engine_with_user(caps=None) -> ValidationEngine:
    user = {"user_id": "u1", "tenant_id": "t1"}
    if caps is not None:
        user["capabilities"] = caps
    return ValidationEngine(_registry(), user=user)


def test_referential_integrity_missing_target_blocks():
    """A relationship id that does not exist among existing records blocks."""
    engine = _engine_with_user()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "target_id": None,
        "after_json": {
            "name": "Mid-semester break",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
            "academic_year_events_id": "evt-999",  # not in existing_records
        },
    }])
    findings = engine.validate_change_set(
        cs, existing_records={
            "evt-1": {"id": "evt-1", "module": "students", "entity": "student_profile"},
        })
    assert any(f.rule_id == "referential_integrity:academic_year_events_id"
               for f in findings)
    assert any(f.severity == "error" for f in findings)


def test_existing_record_conflict_blocks():
    """An update whose before_json mismatches the current record blocks."""
    engine = _engine_with_user()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "update",
        "target_id": "evt-1",
        "after_json": {"name": "Renamed"},
        "before_json": {"name": "Stale Name"},  # does not match current
    }])
    findings = engine.validate_change_set(
        cs, existing_records={"evt-1": {"name": "Current Name"}})
    assert any(f.rule_id == "existing_record_conflict" for f in findings)
    assert any(f.severity == "critical" for f in findings)


def test_tenant_isolation_violation_blocks():
    """An operation targeting another tenant's record blocks."""
    engine = _engine_with_user(["academic.read"])
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "update",
        "target_id": "evt-1",
        "after_json": {"name": "Renamed"},
    }])
    findings = engine.validate_change_set(
        cs, existing_records={"evt-1": {"tenant_id": "other-tenant"}})
    assert any(f.rule_id == "tenant_isolation_violation" for f in findings)
    assert any(f.severity == "critical" for f in findings)


def test_field_permission_missing_blocks():
    """A user lacking required_permissions is blocked for writes."""
    engine = _engine_with_user(["academic.read"])
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "X", "startDate": "2027-01-01",
                       "endDate": "2027-01-05", "academicYear": "2026-2027"},
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id == "field_permission_missing" for f in findings)
    assert any(f.severity == "critical" for f in findings)


def test_field_permission_granted_passes():
    """A user with admin caps passes entity-specific permission checks."""
    engine = _engine_with_user(["admin.read", "infrastructure.read"])
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "X", "startDate": "2027-01-01",
                       "endDate": "2027-01-05", "academicYear": "2026-2027"},
    }])
    findings = engine.validate_change_set(cs)
    assert not any(f.rule_id == "field_permission_missing" for f in findings)


def test_field_permission_no_caps_does_not_block():
    """Unknown/empty capability context is not blocked by RBAC."""
    engine = _engine_with_user()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "X", "startDate": "2027-01-01",
                       "endDate": "2027-01-05", "academicYear": "2026-2027"},
    }])
    findings = engine.validate_change_set(cs)
    assert not any(f.rule_id == "field_permission_missing" for f in findings)


def test_business_rule_valid_date_passes():
    """A valid date satisfies the valid_date business rule."""
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "X", "startDate": "2027-01-01",
                       "endDate": "2027-01-05", "academicYear": "2026-2027"},
    }])
    findings = engine.validate_change_set(cs)
    assert not any(f.rule_id.startswith("business_rule:valid_date") for f in findings)


def test_business_rule_date_order_blocks():
    """startDate after endDate fails the date_order business rule."""
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "X", "startDate": "2027-05-01",
                       "endDate": "2027-01-01", "academicYear": "2026-2027"},
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id in ("date_order", "business_rule:date_order")
               for f in findings)


def test_critical_findings_block_execution():
    """Missing required fields and unresolved critical conflicts block."""
    engine = _engine()
    # Missing required field
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "X"},  # missing startDate/endDate/academicYear
    }])
    findings = engine.validate_change_set(cs)
    blocking = [f for f in findings if f.severity in ("critical", "error")]
    assert any(f.rule_id.startswith("required_field_missing")
               for f in blocking)

    # resolve it: provide all required fields -> no blocking
    cs2 = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "X", "startDate": "2027-01-01",
                       "endDate": "2027-01-05", "academicYear": "2026-2027"},
    }])
    findings2 = engine.validate_change_set(cs2)
    blocking2 = [f for f in findings2 if f.severity in ("critical", "error")]
    assert len(blocking2) == 0


def test_unknown_field_blocks():
    """An unknown field (LLM-invented) is a critical error."""
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": "X", "startDate": "2027-01-01",
                       "endDate": "2027-01-05", "academicYear": "2026-2027",
                       "invented_field": "oops"},
    }])
    findings = engine.validate_change_set(cs)
    assert any(f.rule_id == "unknown_field:invented_field" for f in findings)
    assert any(f.severity == "error" for f in findings)


def test_structured_findings_have_all_fields():
    """Every finding carries rule_id, severity, field_path, actual/expected."""
    engine = _engine()
    cs = _cs([{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {"name": 123,
                       "startDate": "2027-01-01",
                       "endDate": "2027-01-05",
                       "academicYear": "2026-2027"},
    }])
    findings = engine.validate_change_set(cs)
    type_f = next(f for f in findings if f.rule_id == "type_mismatch:name")
    assert type_f.rule_id
    assert type_f.severity
    assert type_f.field_path
    assert type_f.message
    assert type_f.actual_value == 123
    assert type_f.expected_value == "string"
    assert isinstance(type_f.message, str) and len(type_f.message) > 0
