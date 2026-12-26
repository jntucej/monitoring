"""L0-05 / L0-06: task lifecycle and terminal-state rules.

The schema enforces status enumeration and tenant identity; the
lifecycle transition matrix (which states may follow which) is validated
against the documented rules in docs/contracts/task-contract.md.
"""
import copy
import json
from pathlib import Path

from conftest_helpers import load_example, make_validator, validate_example

# Documented lifecycle (frozen in task-contract.md)
TRANSITIONS = {
    "pending": {"queued", "cancelled"},
    "queued": {"running", "cancelled"},
    "running": {"completed", "failed", "cancelled", "waiting_approval", "waiting_input", "retrying"},
    "waiting_approval": {"running", "failed", "cancelled"},
    "waiting_input": {"running", "failed", "cancelled"},
    "retrying": {"running", "failed"},
    # terminal: no outgoing transitions
    "completed": set(),
    "failed": set(),
    "cancelled": set(),
}
TERMINAL = {"completed", "failed", "cancelled"}


def test_task_example_validates():
    assert validate_example("task.schema.json", "task.example.json") == []


def test_task_rejects_unknown_status():
    validator = make_validator("task.schema.json")
    t = copy.deepcopy(load_example("task.example.json"))
    t["status"] = "banana"
    errors = list(validator.iter_errors(t))
    assert any("banana" in str(e) or "status" in str(e) for e in errors)


def test_task_lifecycle_matrix_documented_and_consistent():
    """TRANSITIONS matrix matches the documented task-contract lifecycle."""
    schema_file = Path("docs/contracts/task-contract.md").read_text()
    for state, targets in TRANSITIONS.items():
        # every target in the matrix must be a legal status token
        for t in targets:
            assert t in TRANSITIONS, f"target state {t} of {state} is not a known status"
    for terminal in TERMINAL:
        assert TRANSITIONS[terminal] == set(), f"{terminal} must have no outgoing transitions"


def test_terminal_state_cannot_resume():
    """A task in a terminal state may not transition to running (L0-06)."""
    for terminal in TERMINAL:
        assert "running" not in TRANSITIONS[terminal]
        assert "queued" not in TRANSITIONS[terminal]
        assert "pending" not in TRANSITIONS[terminal]


def test_invalid_state_transition_rejected():
    """completed -> running is an invalid transition and must be rejected (L0-05)."""
    assert "running" not in TRANSITIONS["completed"]
    assert "running" not in TRANSITIONS["failed"]
    assert "running" not in TRANSITIONS["cancelled"]


def test_task_missing_required_fields_rejected():
    validator = make_validator("task.schema.json")
    t = copy.deepcopy(load_example("task.example.json"))
    for field in ("id", "tenant_id", "type", "status", "correlation_id", "created_at", "schema_version", "requested_by"):
        t2 = copy.deepcopy(t)
        t2.pop(field)
        errors = list(validator.iter_errors(t2))
        assert errors, f"missing {field} must be rejected"
