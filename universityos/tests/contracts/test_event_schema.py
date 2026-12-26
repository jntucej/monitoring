"""L0-11: event idempotency and versioning.

- Every event carries an idempotency_key and event_version (both required).
- Unsupported / missing contract versions are rejected (L0-12).
- Duplicate delivery (same idempotency_key) must be detectable so consumers
  do not duplicate a protected operation (L0-11).
"""
import copy
import uuid

from conftest_helpers import load_example, make_validator, validate_example


def test_event_example_validates():
    assert validate_example("event.schema.json", "event.example.json") == []


def test_event_requires_idempotency_key():
    validator = make_validator("event.schema.json")
    e = copy.deepcopy(load_example("event.example.json"))
    del e["idempotency_key"]
    errors = list(validator.iter_errors(e))
    assert any("idempotency_key" in str(e) for e in errors)


def test_event_requires_version():
    validator = make_validator("event.schema.json")
    e = copy.deepcopy(load_example("event.example.json"))
    del e["event_version"]
    errors = list(validator.iter_errors(e))
    assert any("event_version" in str(e) for e in errors)


def test_unsupported_contract_version_rejected():
    """event_version must be a semantic major.minor; free-form is rejected (L0-12)."""
    validator = make_validator("event.schema.json")
    e = copy.deepcopy(load_example("event.example.json"))
    e["event_version"] = "the-latest"
    errors = list(validator.iter_errors(e))
    assert errors


def test_duplicate_idempotency_key_detectable():
    """Simulated consumer-side dedupe: the same idempotency_key must be recognized as a duplicate."""
    seen: dict[str, dict] = {}

    def process(event: dict) -> bool:
        key = event["idempotency_key"]
        if key in seen:
            return False  # duplicate -> do not re-execute the protected operation
        seen[key] = event
        return True

    base = load_example("event.example.json")
    first = process(copy.deepcopy(base))
    # identical redelivery -> must NOT be processed again
    redelivered = process(copy.deepcopy(base))
    assert first is True
    assert redelivered is False, "duplicate event with same idempotency_key must not re-execute"


def test_event_missing_tenant_rejected():
    validator = make_validator("event.schema.json")
    e = copy.deepcopy(load_example("event.example.json"))
    del e["tenant_id"]
    errors = list(validator.iter_errors(e))
    assert any("tenant_id" in str(e) for e in errors)
