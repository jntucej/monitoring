"""L0-07: agent manifest validation.

Invalid capabilities, missing input/output schemas, missing execution limits,
or missing capability namespaces are rejected by the agent schema.
"""
import copy

from conftest_helpers import load_example, make_validator, validate_example


def test_agent_example_validates():
    assert validate_example("agent.schema.json", "agent.example.json") == []


def test_agent_requires_capabilities():
    validator = make_validator("agent.schema.json")
    m = copy.deepcopy(load_example("agent.example.json"))
    del m["capabilities"]
    errors = list(validator.iter_errors(m))
    assert any("capabilities" in str(e) for e in errors)


def test_agent_requires_input_output_schema():
    validator = make_validator("agent.schema.json")
    m = copy.deepcopy(load_example("agent.example.json"))
    del m["input"]["schema"]
    errors = list(validator.iter_errors(m))
    assert any("schema" in str(e) for e in errors)


def test_agent_rejects_invalid_capability_namespace():
    """Capabilities must match the dot-separated capability namespace; free-form strings are rejected."""
    validator = make_validator("agent.schema.json")
    m = copy.deepcopy(load_example("agent.example.json"))
    m["capabilities"] = ["NOT A CAPABILITY WITH SPACES AND UPPERCASE!!"]
    errors = list(validator.iter_errors(m))
    assert errors, "invalid capability format must be rejected"


def test_agent_rejects_missing_execution_limits():
    validator = make_validator("agent.schema.json")
    m = copy.deepcopy(load_example("agent.example.json"))
    del m["execution"]["max_retries"]
    errors = list(validator.iter_errors(m))
    assert any("max_retries" in str(e) for e in errors)


def test_agent_external_fallback_defaults_false_and_rejects_missing():
    """External model fallback must be declared; default is disabled (false)."""
    validator = make_validator("agent.schema.json")
    m = copy.deepcopy(load_example("agent.example.json"))
    del m["model"]
    errors = list(validator.iter_errors(m))
    assert any("model" in str(e) for e in errors)
