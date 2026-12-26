"""CI runner for the merged UniversityOS test suite.

The universityos source is part of this repo (universityos/), so its
pytest suite runs from here with one command - no separate product.

Usage:
    python3 scripts/run-universityos-tests.py                 # whole suite
    python3 scripts/run-universityos-tests.py document_intelligence  # subset
    python3 scripts/run-universityos-tests.py -k "upload or duplicate"  # keyword

Exits non-zero on any failure so it can gate CI.
"""
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
UOS = REPO / "universityos"
TESTS = UOS / "tests"

SUBSETS = ("document_intelligence", "security", "autopilot", "contracts",
           "agent_sdk", "architecture", "deployment", "quality", "web")


def main() -> int:
    args = sys.argv[1:]
    cmd = [sys.executable, "-m", "pytest", "-q", str(TESTS)]
    subset = None
    passthrough: list[str] = []
    for a in args:
        if a in SUBSETS and subset is None:
            subset = a
        else:
            passthrough.append(a)
    if subset:
        cmd.insert(3, str(TESTS / subset))
    else:
        # Whole-suite runs only collect the engine + security suites (the
        # other test dirs have their own module layout and run via their own
        # suites); the contract-reuse invariant test resolves
        # packages/contracts/ relative to CWD, so run from the universityos/
        # root (where that tree lives).
        cmd.insert(3, str(TESTS / "document_intelligence"))
        cmd.extend([str(TESTS / "security")])
    cmd.extend(passthrough)
    env = {**os.environ, "PYTHONPATH": f"{UOS / 'services'}:{UOS / 'quality'}"}
    return subprocess.run(cmd, env=env, cwd=UOS).returncode


if __name__ == "__main__":
    raise SystemExit(main())
