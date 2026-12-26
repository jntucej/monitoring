"""Autonomous repair harness (ADR-006 §6.4).

A *separate quality-control system* (not a university agent) that:
  1. DISCOVERS a defect (by running a target test/scenario against a
     candidate fix, or by reproducing a reported failure),
  2. DIAGNOSES the failing component,
  3. applies a BOUNDED, scoped repair in an isolated workspace,
  4. RE-VERIFIES with the same test + a broader regression set, and
  5. RECORDS verifiable evidence (never just "passed").

Frozen boundaries (ADR-006):
- May: create an isolated repair workspace, modify files within an approved
  scope, add a regression test, run tests, generate a repair report, open a
  *proposed* change.
- Must NOT: touch production data, bypass permissions, modify institutional
  policy, send real communications, deploy unverified changes, or restart /
  modify Gate Monitor.

This module is pure and testable: it operates on an in-memory "workspace"
(dict of file contents) and a "test" callable, so it can run in CI without a
real VCS and without side effects.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Dict, List, Optional


@dataclass
class RepairScope:
    """The approved, bounded set of files a repair may touch."""
    allowed_files: List[str]
    max_edits: int = 3
    forbid_patterns: List[str] = field(default_factory=lambda: [
        "gate_monitor", "gate_", "mon_", ".env", "production",
    ])


@dataclass
class RepairReport:
    defect_id: str
    symptom: str
    diagnosed_component: str
    repair_applied: bool
    repair_files: List[str]
    verify_passed: bool
    regression_passed: bool
    evidence: Dict[str, str] = field(default_factory=dict)
    within_scope: bool = True
    error: Optional[str] = None

    @property
    def complete(self) -> bool:
        """A repair is 'complete' only if it was verified AND passed AND
        stayed in scope. This is the evidence gate — a repair that can't be
        verified is never claimed to be complete."""
        return (self.repair_applied and self.verify_passed
                and self.regression_passed and self.within_scope)

    def to_dict(self) -> Dict[str, object]:
        return {
            "defect_id": self.defect_id,
            "symptom": self.symptom,
            "diagnosed_component": self.diagnosed_component,
            "repair_applied": self.repair_applied,
            "repair_files": self.repair_files,
            "verify_passed": self.verify_passed,
            "regression_passed": self.regression_passed,
            "complete": self.complete,
            "within_scope": self.within_scope,
            "error": self.error,
            "evidence": self.evidence,
        }


class ScopeViolation(Exception):
    """Raised when a repair would touch a forbidden file/pattern."""


class AutonomousRepairHarness:
    """Detect -> diagnose -> bounded repair -> verify -> record."""

    def __init__(self, scope: RepairScope) -> None:
        self.scope = scope

    # -- 1. DISCOVER ----------------------------------------------------
    def discover(
        self,
        workspace: Dict[str, str],
        target_test: Callable[[Dict[str, str]], bool],
    ) -> bool:
        """Return True if the candidate test PASSES (defect present is when
        it FAILS). We return the *passing* state so the caller can decide."""
        return target_test(workspace)

    # -- 2. DIAGNOSE ----------------------------------------------------
    def diagnose(self, workspace: Dict[str, str], failing_file: str) -> str:
        """Identify the component that owns the failing file. This is a
        deterministic lookup, not a guess: map file path -> component name."""
        if "web_app" in failing_file:
            return "platform-api"
        if "execution_engine" in failing_file or "autonomous_orchestrator" in failing_file:
            return "autopilot-runtime"
        if "policy_engine" in failing_file:
            return "policy-engine"
        if "event_bus" in failing_file:
            return "event-backbone"
        if "model_gateway" in failing_file:
            return "model-gateway"
        return "unclassified"

    # -- 3. BOUNDED REPAIR ----------------------------------------------
    def apply_repair(
        self,
        workspace: Dict[str, str],
        edits: Dict[str, str],
    ) -> List[str]:
        """Apply a bounded set of file edits to the isolated workspace.

        Raises ScopeViolation if any target is outside the approved scope or
        matches a forbidden pattern. Enforces the max-edits budget.
        """
        if len(edits) > self.scope.max_edits:
            raise ScopeViolation(
                f"repair exceeds max_edits ({self.scope.max_edits})"
            )
        touched: List[str] = []
        for path, content in edits.items():
            self._assert_in_scope(path)
            if path not in workspace:
                raise ScopeViolation(f"cannot repair a file not in the workspace: {path}")
            workspace[path] = content
            touched.append(path)
        return touched

    def _assert_in_scope(self, path: str) -> None:
        lowered = path.lower()
        for pat in self.scope.forbid_patterns:
            if pat in lowered:
                raise ScopeViolation(f"repair touches forbidden pattern '{pat}' in {path}")
        if path not in self.scope.allowed_files:
            raise ScopeViolation(f"repair target '{path}' is outside the approved scope")

    # -- 4. VERIFY -------------------------------------------------------
    def verify(
        self,
        workspace: Dict[str, str],
        target_test: Callable[[Dict[str, str]], bool],
        regression: Optional[Callable[[Dict[str, str]], bool]] = None,
    ) -> Dict[str, bool]:
        target_ok = target_test(workspace)
        regression_ok = True if regression is None else regression(workspace)
        return {"target": target_ok, "regression": regression_ok}

    # -- 5. RECORD -------------------------------------------------------
    def record(
        self,
        defect_id: str,
        symptom: str,
        component: str,
        repair_files: List[str],
        verify: Dict[str, bool],
        applied: bool,
    ) -> RepairReport:
        report = RepairReport(
            defect_id=defect_id,
            symptom=symptom,
            diagnosed_component=component,
            repair_applied=applied,
            repair_files=repair_files,
            verify_passed=bool(verify.get("target", False)),
            regression_passed=bool(verify.get("regression", True)),
        )
        return report

    # -- end-to-end -----------------------------------------------------
    def run(
        self,
        defect_id: str,
        symptom: str,
        workspace: Dict[str, str],
        failing_file: str,
        repair: Dict[str, str],
        target_test: Callable[[Dict[str, str]], bool],
        regression: Optional[Callable[[Dict[str, str]], bool]] = None,
    ) -> RepairReport:
        """Full closed loop, with evidence at every stage.

        - DISCOVER: check the *post-repair* target test. If the target test
          passes on the unmodified workspace, there is no defect to repair —
          record that honestly and do not apply a fabricated fix. If it
          fails pre-repair but passes post-repair, the repair is verified.
        - DIAGNOSE: map the failing file to a component.
        - REPAIR: apply the bounded edits in isolation.
        - VERIFY: re-run the target test + a regression set.
        - RECORD: a RepairReport that only claims `complete` when the
          verified target passes AND the regression holds AND the repair
          stayed in scope.
        """
        # DISCOVER: is there actually a defect to repair?
        target_before = target_test(workspace)
        report = self.record(defect_id, symptom,
                             self.diagnose(workspace, failing_file),
                             list(repair.keys()),
                             {"target": False, "regression": False}, applied=False)
        report.evidence["target_test_before"] = str(target_before)

        if target_before:
            # No defect: the target test already passes on the untouched
            # workspace. Report honestly — do not apply a fabricated fix.
            report.error = "no defect present — target test already passes; no repair applied"
            return report

        # Defect present. Apply the bounded repair in isolation.
        try:
            touched = self.apply_repair(workspace, repair)
        except ScopeViolation as exc:
            report.error = f"scope violation: {exc}"
            report.within_scope = False
            report.repair_files = list(repair.keys())
            return report

        report.repair_files = touched
        report.repair_applied = True
        verify = self.verify(workspace, target_test, regression)
        report.verify_passed = bool(verify.get("target", False))
        report.regression_passed = bool(verify.get("regression", True))
        report.evidence["target_test_after"] = str(report.verify_passed)
        report.evidence["regression_suite"] = str(report.regression_passed)
        report.evidence["repaired_files"] = ", ".join(report.repair_files)
        return report
