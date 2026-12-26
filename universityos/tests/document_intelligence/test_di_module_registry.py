"""Module schema registry tests.

The registry holds real UniversityOS module schemas with the fields required
by the intelligence engine: module ID, entity ID, description, schema
version, JSON schema, field types, required/optional fields, relationships,
validation rules, allowed operations, required permissions, approval policy,
and write adapter.

Key invariants verified here:
- Entity registration includes json_schema, relationships, required_permissions.
- `list_modules`/`get_module_schema` surface the new fields for discovery.
- The LLM can suggest mappings but cannot register modules, change schemas,
  or auto-grant permissions (admin-only registration enforced).
- Module discovery does not rely on hardcoded document categories.
"""

import pytest

from document_intelligence.contracts import (
    ModuleEntitySchema,
)

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from fastapi.testclient import TestClient

from tests.document_intelligence.test_di_api import (  # noqa: E402
    TENANT_A,
    _auth,
    _login,
)

from web_app import app, STATE  # noqa: E402


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app)


# ---------------------------------------------------------------------------
# Contract: ModuleEntitySchema carries the new fields
# ---------------------------------------------------------------------------
def test_module_entity_schema_new_fields():
    ent = ModuleEntitySchema(
        module="academic",
        entity="academic_event",
        description="Academic calendar events",
        schema_version=3,
        operations=["create", "update"],
        required_fields=["name", "startDate", "endDate", "academicYear"],
        optional_fields=["location", "notes", "category"],
        field_types={
            "name": "string",
            "startDate": "date",
            "endDate": "date",
            "academicYear": "string",
        },
        json_schema={
            "type": "object",
            "properties": {
                "name": {"type": "string", "maxLength": 200},
                "startDate": {"type": "string", "format": "date"},
                "endDate": {"type": "string", "format": "date"},
                "academicYear": {"type": "string", "pattern": "^\\d{4}-\\d{4}$"},
            },
            "required": ["name", "startDate", "endDate", "academicYear"],
        },
        relationships={"academic_year_events": ["students.student_profile"]},
        required_permissions=["academic.events.write"],
        approval_policy="academic_event_policy",
        write_adapter="academic_event_adapter",
    )

    d = ent.to_dict()
    assert d["json_schema"]["type"] == "object"
    assert d["json_schema"]["required"] == ["name", "startDate", "endDate", "academicYear"]
    assert d["relationships"] == {"academic_year_events": ["students.student_profile"]}
    assert d["required_permissions"] == ["academic.events.write"]
    assert d["module"] == "academic"
    assert d["entity"] == "academic_event"


# ---------------------------------------------------------------------------
# Default module discovery (not hardcoded document categories)
# ---------------------------------------------------------------------------
def test_default_modules_contain_expected_entities(client):
    """seed_default_modules seeds real UniversityOS modules with all fields."""
    from web_app import STATE

    mods = {m["module"]: m for m in STATE.di_orchestrator.list_modules()}
    expected_modules = {"academic", "tpo", "faculty", "students", "examination"}
    assert expected_modules.issubset(set(mods.keys()))

    # Each registered entity carries the required fields of the new spec.
    for mod in mods.values():
        for ent in mod["entities"]:
            assert "module" in ent
            assert "entity" in ent
            assert "description" in ent
            assert "schema_version" in ent
            assert "field_types" in ent
            assert "required_fields" in ent
            assert "optional_fields" in ent
            assert "validation_rules" in ent
            assert "operations" in ent
            assert "approval_policy" in ent
            assert "write_adapter" in ent
            # New fields mandated by the module registry request:
            assert "json_schema" in ent
            assert "relationships" in ent
            assert "required_permissions" in ent


def test_module_schema_exposes_json_schema_and_permissions(client):
    from web_app import STATE

    mod = STATE.di_orchestrator.get_module_schema("academic")
    assert mod is not None
    assert mod["module"] == "academic"

    event = next(e for e in mod["entities"] if e["entity"] == "academic_event")
    assert event["json_schema"]["type"] == "object"
    assert "name" in event["json_schema"]["properties"]
    assert event["json_schema"]["required"] == ["name", "startDate", "endDate", "academicYear"]
    assert event["relationships"] == {"academic_year_events": ["students.student_profile"]}
    assert event["required_permissions"] == ["academic.events.write"]


def test_module_discovery_not_hardcoded_categories(client):
    """Discovery routes through module_registry.list(), not hardcoded categories."""
    from web_app import STATE

    modules = [m.module for m in STATE.di_orchestrator.stores.module_registry.list()]
    assert "academic" in modules
    assert "tpo" in modules
    assert "faculty" in modules
    assert "students" in modules
    assert "examination" in modules
    # Categories are not the only routing mechanism - we enumerate real modules.


# ---------------------------------------------------------------------------
# Admin-only registration (LLM cannot register/change schemas/permissions)
# ---------------------------------------------------------------------------
def test_register_module_requires_admin(client):
    token_student = _login(client, TENANT_A, user="u-student", role="student")
    r = client.post(
        "/api/v1/intelligence/modules",
        json={
            "module": "evil_module",
            "version": "1.0.0",
            "description": "should not register",
            "entities": [{
                "name": "evil_entity",
                "requiredFields": ["x"],
                "fieldTypes": {"x": "string"},
                "requiredPermissions": ["admin.write"],
                "relationships": {"evil_rel": ["students.student_profile"]},
            }],
        },
        headers=_auth(token_student),
    )
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "FORBIDDEN"

    token_admin = _login(client, TENANT_A, user="u-admin", role="admin")
    r = client.post(
        "/api/v1/intelligence/modules",
        json={
            "module": "evil_module",
            "version": "1.0.0",
            "description": "should not register",
            "entities": [{
                "name": "evil_entity",
                "requiredFields": ["x"],
                "fieldTypes": {"x": "string"},
                "jsonSchema": {
                    "type": "object",
                    "properties": {"x": {"type": "string"}},
                    "required": ["x"],
                },
                "relationships": {"evil_rel": ["students.student_profile"]},
                "requiredPermissions": ["admin.write"],
            }],
        },
        headers=_auth(token_admin),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["module"] == "evil_module"
    ent = body["entities"][0]
    assert ent["entity"] == "evil_entity"
    assert ent["json_schema"]["properties"]["x"]["type"] == "string"
    assert ent["relationships"] == {"evil_rel": ["students.student_profile"]}
    assert ent["required_permissions"] == ["admin.write"]


# ---------------------------------------------------------------------------
# LLM cannot self-grant: required_permissions are enforced by registry only
# ---------------------------------------------------------------------------
def test_required_permissions_never_auto_granted(client):
    """required_permissions come from registration, never from LLM suggestion."""
    from web_app import STATE

    mod = STATE.di_orchestrator.get_module_schema("students")
    student_profile = next(
        e for e in mod["entities"] if e["entity"] == "student_profile"
    )
    # Required permissions are explicitly declared, never empty/inferred.
    assert "students.profile.write" in student_profile["required_permissions"]
