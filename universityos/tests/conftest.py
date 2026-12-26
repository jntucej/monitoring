"""conftest: make `conftest_helpers` importable as a top-level module for every
test package under tests/ (contracts, security, architecture)."""
import sys
from pathlib import Path

import pytest

# The directory containing the conftest_helpers module
_HELPERS_DIR = str(Path(__file__).resolve().parent / "contracts")

# The tests root (so `conftest_helpers` resolves regardless of cwd)
_TESTS_ROOT = str(Path(__file__).resolve().parent)

# Polyglot trees: services/ and quality/ expose top-level modules the tests
# import (event_bus, autonomous_orchestrator, repair.autonomous_repair, ...).
_REPO_ROOT = Path(__file__).resolve().parents[1]
_SERVICE_DIRS = (_REPO_ROOT / "services", _REPO_ROOT / "quality")

for p in (_HELPERS_DIR, _TESTS_ROOT, *[str(d) for d in _SERVICE_DIRS if d.is_dir()]):
    if p not in sys.path:
        sys.path.insert(0, p)


@pytest.fixture
def helpers():
    import conftest_helpers
    return conftest_helpers
