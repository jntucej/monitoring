"""Continuous Engineering Harness — self-tests.

The harness must be deterministic, bounded, and correct. These tests
verify the state machine, task selection, bounded execution, persistence,
and that it never declares VERIFIED without passing test evidence.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import harness as harness_mod  # noqa: E402
from harness import Harness, HarnessState, Task  # noqa: E402


def test_state_machine_progression():
    assert HarnessState.DISCOVER.next() is HarnessState.PLANNED
    assert HarnessState.PLANNED.next() is HarnessState.IMPLEMENTING
    assert HarnessState.IMPLEMENTING.next() is HarnessState.VALIDATING
    assert HarnessState.VALIDATING.next() is HarnessState.REPAIRING
    assert HarnessState.REPAIRING.next() is HarnessState.VALIDATING  # repair loops to validate
    assert HarnessState.BLOCKED.next() is HarnessState.BLOCKED  # terminal
    assert HarnessState.COMPLETED.next() is HarnessState.COMPLETED  # terminal


def test_verifying_requires_test_evidence():
    """A task must not be marked VERIFIED without successful test evidence."""
    h = Harness()
    t = Task(task_id="R1", requirement_id="R1", status="IMPLEMENTED")
    h.tasks = [t]
    # Simulate: tests fail -> task must end up BLOCKED, not VERIFIED.
    h.run_tests = lambda paths=None: {"passed": False, "exit_code": 1, "output_tail": ""}
    h.discover = lambda: None  # skip real discovery; use the synthetic task
    report = h.run()
    assert t.status == "BLOCKED"
    assert t.evidence == [] or not any("passed" in e for e in t.evidence)


def test_verifying_on_passing_tests():
    h = Harness()
    t = Task(task_id="R1", requirement_id="R1", status="TESTED")
    h.tasks = [t]
    h.run_tests = lambda paths=None: {"passed": True, "exit_code": 0, "output_tail": ""}
    h.discover = lambda: None
    report = h.run()
    assert t.status == "VERIFIED"
    assert any("passed" in e for e in t.evidence)


def test_bounded_execution():
    """The harness must stop after MAX_TOTAL_CYCLES, never loop forever."""
    h = Harness()
    # A task that is always incomplete and always fails.
    h.tasks = [Task(task_id="R1", requirement_id="R1", status="IMPLEMENTING")]
    h.run_tests = lambda paths=None: {"passed": False, "exit_code": 1, "output_tail": ""}
    # Force the loop to always see the same failing task.
    h.discover = lambda: None
    h.select_next_task = lambda: h.tasks[0]
    report = h.run()
    assert report["cycles"] <= harness_mod.MAX_TOTAL_CYCLES
    assert report["final_state"] == "BLOCKED"


def test_deterministic_task_selection():
    h = Harness()
    h.tasks = [
        Task(task_id="P1", requirement_id="P1", status="VERIFIED"),
        Task(task_id="P2", requirement_id="P2", status="NOT_STARTED"),
        Task(task_id="P3", requirement_id="P3", status="NOT_STARTED"),
    ]
    assert h.select_next_task().task_id == "P2"
    h.tasks[1].status = "VERIFIED"
    assert h.select_next_task().task_id == "P3"
    h.tasks[2].status = "VERIFIED"
    assert h.select_next_task() is None


def test_persistence_writes_harness_state():
    h = Harness()
    h.tasks = [Task(task_id="P1", requirement_id="P1", status="IMPLEMENTING")]
    h.persist()
    state_file = Path("/root/universityos/docs/autonomous/HARNESS_STATE.json")
    assert state_file.is_file()
    import json
    data = json.loads(state_file.read_text())
    assert data["state"] in [s.value for s in HarnessState]
    assert any(t["task_id"] == "P1" for t in data["tasks"])


def test_harness_does_not_recurse_into_unbounded_agents():
    """The harness must not spawn sub-agents or models; it only runs tests.
    Verified by the absence of any recursive harness invocation in its source."""
    import inspect
    src = inspect.getsource(harness_mod.Harness.run)
    assert "Harness()" not in src, "harness.run must not recursively spawn Harness"


def test_read_ledger_parses_requirement_rows(tmp_path):
    """Regression: the ledger table has a 'Req ID' column, so requirement ids
    land in cells[0] after strip('|') and status in cells[2]. The parser must
    actually read requirement rows (not return empty), or the harness can never
    close the loop. A stale parser that returns {} silently makes the harness
    report COMPLETED with zero tasks — the exact failure this test guards.
    """
    (tmp_path / "docs/autonomous").mkdir(parents=True)
    (tmp_path / "docs/autonomous/IMPLEMENTATION_LEDGER.md").write_text(
        "# IMPLEMENTATION_LEDGER\n\n"
        "| Req ID | Description | Status | Files | Tests | Evidence | Known Limitations |\n"
        "|---|---|---|---|---|---|---|\n"
        "| P0-01 | Phase 0 | VERIFIED | a.py | t.py | ok | — |\n"
        "| P8-01 | Phase 8 | PARTIAL | b.py | t.py | partial | — |\n"
        "| HARN-01 | Harness | VERIFIED | c.py | t.py | ok | — |\n"
        "\n## Summary\n\n- text not a row\n"
    )
    h = Harness(repo=tmp_path)
    statuses = h._read_ledger()
    assert statuses == {"P0-01": "VERIFIED", "P8-01": "PARTIAL", "HARN-01": "VERIFIED"}


def test_harness_selects_partial_task_from_real_ledger(tmp_path):
    """A PARTIAL requirement in the ledger must be selected for work (it is not
    VERIFIED), while VERIFIED ones are skipped. This is the live-tree
    re-verification the harness owes: a requirement can regress, so it is
    chosen by its current status, not a remembered one."""
    (tmp_path / "docs/autonomous").mkdir(parents=True)
    (tmp_path / "docs/autonomous/IMPLEMENTATION_LEDGER.md").write_text(
        "| Req ID | Description | Status | Files |\n"
        "|---|---|---|---|\n"
        "| P0-01 | Phase 0 | VERIFIED | a.py |\n"
        "| P8-01 | Phase 8 | PARTIAL | b.py |\n"
    )
    h = Harness(repo=tmp_path)
    h.discover()
    chosen = h.select_next_task()
    assert chosen is not None
    assert chosen.task_id == "P8-01"
    assert chosen.status == "PARTIAL"

