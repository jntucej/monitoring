"""Bridge to the Rust memory engine via its in-memory reference store.

The Rust engine is built as a library; this Python bridge uses a small
in-process Python mirror of the reference store so the web layer can
report tenant record counts without spawning the Rust binary on every
request. The authoritative persistent store is PostgreSQL (Phase 8).
"""
from __future__ import annotations

from typing import Dict

# Tenant -> record count, populated by the memory write path.
_TENANT_COUNTS: Dict[str, int] = {}


def tenant_record_count(tenant_id: str) -> int:
    return _TENANT_COUNTS.get(tenant_id, 0)


def record_inserted(tenant_id: str) -> None:
    _TENANT_COUNTS[tenant_id] = _TENANT_COUNTS.get(tenant_id, 0) + 1
