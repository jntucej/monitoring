"""L0-12: explicit contract versioning.

- Every schema and example carries an explicit version.
- Unsupported / malformed versions are rejected.
- The six core schemas are present and are internally valid Draft 2020-12.
"""
import json
from pathlib import Path

from conftest_helpers import make_validator, validate_example

SCHEMA_DIR = Path("packages/contracts/schemas")
EXAMPLE_DIR = Path("packages/contracts/examples")
CORE_SCHEMAS = [
    "common.schema.json",
    "agent.schema.json",
    "task.schema.json",
    "memory.schema.json",
    "permission.schema.json",
    "event.schema.json",
]


def test_all_six_schemas_present_and_valid():
    for name in CORE_SCHEMAS:
        assert (SCHEMA_DIR / name).is_file(), f"{name} missing"
        validator = make_validator(name)  # check_schema runs internally
        assert validator is not None


def test_schema_version_field_is_explicit_in_payload_schemas():
    """payload schemas (task/memory) carry an explicit schema_version."""
    task = json.loads((EXAMPLE_DIR / "task.example.json").read_text())
    mem = json.loads((EXAMPLE_DIR / "memory.example.json").read_text())
    assert "schema_version" in task
    assert "schema_version" in mem
    assert task["schema_version"] == "1.0"


def test_unsupported_version_rejected():
    validator = make_validator("task.schema.json")
    t = json.loads((EXAMPLE_DIR / "task.example.json").read_text())
    t["schema_version"] = "0.9-rc"  # malformed / not the contract version
    errors = list(validator.iter_errors(t))
    # '0.9-rc' does not match the ^\d+\.\d+$ pattern -> rejected
    assert errors, "malformed/unsupported schema_version must be rejected"


def test_event_version_must_match_semver_minor_pattern():
    validator = make_validator("event.schema.json")
    e = json.loads((EXAMPLE_DIR / "event.example.json").read_text())
    e["event_version"] = "2"  # missing minor
    assert list(validator.iter_errors(e))


def test_all_examples_validate_against_their_schemas():
    mapping = {
        "task.schema.json": "task.example.json",
        "agent.schema.json": "agent.example.json",
        "memory.schema.json": "memory.example.json",
        "event.schema.json": "event.example.json",
        "permission.schema.json": "permission.decision.example.json",
    }
    for schema, example in mapping.items():
        assert validate_example(schema, example) == []
