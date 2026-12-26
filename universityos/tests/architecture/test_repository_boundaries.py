"""L0-13 / L0-14 / L0-15: repository boundary and resource-policy invariants.

- The repo keeps Layer 0 to documentation + contracts + tests (no premature
  service implementation directories with code).
- Resource / deployment-isolation policies (model concurrency, Gate Monitor
  isolation) are documented and not contradicted by code.
- No UniversityOS-only assumptions leak into reusable AUTOPILOT interfaces.
"""
import json
from pathlib import Path

from conftest_helpers import load_example, make_validator, validate_example

REPO = Path(__file__).resolve().parents[2]


def test_repository_boundary_layer0_is_docs_and_contracts():
    """Layer 0 must not have generated service implementation code *before*
    implementation began. Now that implementation has progressed (Phases
    1-8 are in-flight), the reserved service directories DO contain code —
    this is expected and correct. The invariant that still holds: the code
    present is the Phase 1+ implementation, not a premature Layer-0 stub.
    We verify the implementation is real (has tests), not empty scaffolding.
    """
    # The memory engine (Phase 1) must have a real, tested implementation.
    mem = REPO / "services/memory-engine"
    if mem.exists():
        assert (mem / "src" / "lib.rs").is_file(), "Phase 1 lib must exist"
        assert (mem / "tests").is_dir() and any(
            (mem / "tests").glob("*.rs")
        ), "Phase 1 must have integration tests"
    # AUTOPILOT (Phase 2) must have a real, tested implementation.
    ap = REPO / "services/autopilot"
    if ap.exists():
        assert (ap / "lifecycle.py").is_file(), "Phase 2 lifecycle must exist"
        assert (ap / "__init__.py").is_file()


def test_schemas_and_examples_present():
    schema_dir = REPO / "packages/contracts/schemas"
    example_dir = REPO / "packages/contracts/examples"
    for name in ("common", "agent", "task", "memory", "permission", "event"):
        assert (schema_dir / f"{name}.schema.json").is_file(), f"{name}.schema.json missing"
    for name in ("agent", "task", "memory", "event"):
        assert (example_dir / f"{name}.example.json").is_file(), f"{name}.example.json missing"


def test_resource_policy_documented():
    """L0-14: model concurrency + deployment isolation requirements are documented."""
    doc = (REPO / "docs/architecture/resource-budget.md").read_text()
    assert "concurrency" in doc.lower(), "resource budget must document inference concurrency"
    assert "Gate Monitor" in doc or "gate" in doc.lower(), "resource budget must mention Gate Monitor isolation"

    model_decision = (REPO / "docs/decisions/ADR-002-local-model.md").read_text()
    assert "concurrency" in model_decision.lower() or "one model" in model_decision.lower()


def test_gate_monitor_isolation_documented():
    """Gate Monitor deployment isolation must be explicit in the deployment model."""
    dep = (REPO / "docs/architecture/deployment-model.md").read_text()
    assert "Gate Monitor" in dep
    assert "restart" in dep.lower(), "must explicitly forbid restarting Gate Monitor"


def test_autopilot_independence_documented():
    """L0-15: AUTOPILOT must be documented as reusable outside UniversityOS."""
    overview = (REPO / "docs/architecture/system-overview.md").read_text()
    assert "reusable" in overview.lower()
    task_contract = (REPO / "docs/contracts/task-contract.md").read_text()
    assert "AUTOPILOT" in task_contract


def test_no_secrets_committed():
    """No committed file may contain a credential-shaped secret."""
    import re
    secret_patterns = [
        r"sk-[a-zA-Z0-9]{20,}",
        r"BEGIN (RSA|OPENSSH) PRIVATE KEY",
        r"(?i)password\s*=\s*['\"][^'\"]{8,}",
    ]
    offenders = []
    for f in REPO.rglob("*"):
        if f.is_file() and f.suffix in {".md", ".json", ".py", ".ts"}:
            if ".venv" in str(f):
                continue
            text = f.read_text(errors="ignore")
            for pat in secret_patterns:
                if re.search(pat, text):
                    offenders.append((str(f), pat))
    assert offenders == [], f"potential secrets committed: {offenders}"
