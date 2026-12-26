"""Shared helpers for contract / security / architecture tests.

Loads JSON Schemas and example payloads, and provides a resolvable
validator so that `$ref`s across schemas (`common.schema.json#/$defs/...`)
are resolved. Every test MUST use real validation — a test that was not
run is not passed.
"""
from __future__ import annotations

import copy
import json
from pathlib import Path

from jsonschema.validators import Draft202012Validator
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012

CONTRACTS_DIR = Path(__file__).resolve().parents[2] / "packages" / "contracts"
SCHEMA_DIR = CONTRACTS_DIR / "schemas"
EXAMPLE_DIR = CONTRACTS_DIR / "examples"


def _load(name: str) -> dict:
    return json.loads((SCHEMA_DIR / name).read_text())


def build_registry() -> Registry:
    """Build a referencing registry from every .json in the schemas dir."""
    registry = Registry()
    for path in SCHEMA_DIR.glob("*.json"):
        schema = json.loads(path.read_text())
        resource = Resource.from_contents(schema, default_specification=DRAFT202012)
        registry = registry.with_resource(schema.get("$id", path.name), resource)
    return registry


def make_validator(schema_name: str) -> Draft202012Validator:
    """Return a Draft2020-12 validator for the named schema, with cross-schema refs resolved."""
    registry = build_registry()
    schema = _load(schema_name)
    Draft202012Validator.check_schema(schema)  # the schema itself must be valid
    return Draft202012Validator(schema, registry=registry)


def load_example(name: str) -> dict:
    return json.loads((EXAMPLE_DIR / name).read_text())


def validate_example(schema_name: str, example_name: str) -> list[str]:
    """Validate one example against its schema. Returns a list of error messages (empty = valid)."""
    validator = make_validator(schema_name)
    example = load_example(example_name)
    return [str(e) for e in validator.iter_errors(example)]


def mutate(example: dict, fn) -> dict:
    e = copy.deepcopy(example)
    return fn(e) or e
