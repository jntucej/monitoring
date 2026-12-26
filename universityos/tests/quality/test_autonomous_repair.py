"""Tests for the Autonomous Repair Harness (ADR-006 §6.4).

These prove the closed loop: discover -> diagnose -> bounded repair ->
verify -> record, with hard evidence (a repair only claims 'complete' when
it was verified, passed, and stayed in scope), and that forbidden files
(Gate Monitor, production, .env) are refused.
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "quality"))

import pytest
from repair.autonomous_repair import (
    AutonomousRepairHarness, RepairScope, ScopeViolation,
)


def _harness() -> AutonomousRepairHarness:
    return AutonomousRepairHarness(RepairScope(
        allowed_files=["services/web_app.py", "services/execution_engine.py"],
        max_edits=2,
    ))


def test_repair_detects_and_fixes_and_verifies():
    h = _harness()
    workspace = {"services/web_app.py": "def health():\n    return {'status': 'down'}\n"}

    def target(ws):
        return "'healthy'" in ws.get("services/web_app.py", "")

    def regression(ws):
        return "def health" in ws.get("services/web_app.py", "")

    report = h.run(
        defect_id="REPAIR-001",
        symptom="health endpoint reports down",
        workspace=workspace,
        failing_file="services/web_app.py",
        repair={"services/web_app.py": "def health():\n    return {'status': 'healthy'}\n"},
        target_test=target,
        regression=regression,
    )
    assert report.diagnosed_component == "platform-api"
    assert report.repair_applied
    assert report.verify_passed
    assert report.regression_passed
    assert report.complete  # evidence gate held
    assert "services/web_app.py" in report.repair_files


def test_repair_refuses_forbidden_files():
    h = _harness()
    workspace = {"services/web_app.py": "x", "gate_monitor/db.py": "x"}
    report = h.run(
        defect_id="REPAIR-002",
        symptom="attempted to touch Gate Monitor",
        workspace=workspace,
        failing_file="gate_monitor/db.py",
        repair={"gate_monitor/db.py": "x"},
        target_test=lambda ws: False,
    )
    # Gate Monitor is forbidden: the repair is refused, never applied.
    assert not report.repair_applied
    assert not report.complete
    assert "forbidden" in (report.error or "")
    assert "gate_monitor/db.py" not in workspace or workspace.get("gate_monitor/db.py") == "x"


def test_repair_out_of_scope_is_refused():
    h = _harness()
    workspace = {"services/execution_engine.py": "x", "services/other.py": "y"}
    report = h.run(
        defect_id="REPAIR-003",
        symptom="repair targets a file outside the approved scope",
        workspace=workspace,
        failing_file="services/other.py",
        repair={"services/other.py": "z"},
        target_test=lambda ws: False,
    )
    assert not report.repair_applied
    assert not report.complete
    assert "outside the approved scope" in (report.error or "")


def test_repair_does_not_claim_complete_when_verification_fails():
    h = _harness()
    workspace = {"services/web_app.py": "broken"}

    # A "fix" that does not actually make the target test pass.
    report = h.run(
        defect_id="REPAIR-004",
        symptom="incomplete fix",
        workspace=workspace,
        failing_file="services/web_app.py",
        repair={"services/web_app.py": "still broken"},
        target_test=lambda ws: "'ok'" in ws.get("services/web_app.py", ""),
        regression=lambda ws: True,
    )
    # Repair was applied, but verification failed -> never claimed complete.
    assert report.repair_applied
    assert not report.verify_passed
    assert not report.complete


def test_max_edits_budget_enforced():
    scope = RepairScope(
        allowed_files=["a.py", "b.py", "c.py", "d.py", "e.py"],
        max_edits=2,
    )
    h = AutonomousRepairHarness(scope)
    workspace = {k: "x" for k in ["a.py", "b.py", "c.py", "d.py", "e.py"]}
    with pytest.raises(ScopeViolation):
        h.apply_repair(workspace, {"a.py": "1", "b.py": "2", "c.py": "3"})





def test_no_defect_present_reports_honesty():
    """When the target test passes on the *untouched* workspace, the harness
    must not fabricate a repair — it records 'no defect present'."""
    h = _harness()
    workspace = {"services/web_app.py": "def health():\n    return {'status': 'healthy'}\n"}
    report = h.run(
        defect_id="REPAIR-006",
        symptom="nothing to repair",
        workspace=workspace,
        failing_file="services/web_app.py",
        repair={"services/web_app.py": "irrelevant"},
        target_test=lambda ws: "'healthy'" in ws.get("services/web_app.py", ""),
    )
    assert not report.repair_applied
    assert not report.complete
    assert "no defect present" in (report.error or "")
