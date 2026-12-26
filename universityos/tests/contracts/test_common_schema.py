"""L0-01 / L0-02 / L0-03 / L0-12: common identity contract.

- common.schema.json is a valid Draft 2020-12 schema (no orphan refs).
- Tenant identity is required on tenant-scoped objects; missing tenant_id is rejected.
- System scope is an explicit documented value, not a fake institution ID.
"""
import copy
import json
from pathlib import Path

import pytest

from conftest_helpers import load_example, make_validator, validate_example


def test_common_schema_is_valid_draft202012():
    validator = make_validator("common.schema.json")
    assert validator is not None


def test_common_schema_defs_complete():
    schema = json.loads(Path("packages/contracts/schemas/common.schema.json").read_text())
    expected = {"uuid", "iso8601Utc", "tenantId", "correlationId", "schemaVersion", "systemScope"}
    assert expected.issubset(set(schema["$defs"].keys()))
    # 'system' must be a first-class documented scope value, not a fake institution ID
    assert "system" in schema["$defs"]["systemScope"]["enum"]


def test_task_example_validates():
    assert validate_example("task.schema.json", "task.example.json") == []


def test_missing_tenant_id_rejected():
    validator = make_validator("task.schema.json")
    example = copy.deepcopy(load_example("task.example.json"))
    example.pop("tenant_id")
    errors = list(validator.iter_errors(example))
    assert any("tenant_id" in str(e) for e in errors)


def test_event_example_validates():
    assert validate_example("event.schema.json", "event.example.json") == []


def test_event_missing_tenant_id_rejected():
    validator = make_validator("event.schema.json")
    example = copy.deepcopy(load_example("event.example.json"))
    example.pop("tenant_id")
    errors = list(validator.iter_errors(example))
    assert any("tenant_id" in str(e) for e in errors)


def test_agent_example_validates():
    assert validate_example("agent.schema.json", "agent.example.json") == []


def test_permission_examples_validate():
    assert validate_example("permission.schema.json", "permission.request.example.json") == []
    assert validate_example("permission.schema.json", "permission.decision.example.json") == []
