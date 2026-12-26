"""Unit tests for the in-memory stores.

Covers: duplicate SHA-256 rejection, document id uniqueness, tenant
isolation on list operations, and the append-only audit event store.
"""
from __future__ import annotations

import hashlib
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.contracts import (  # noqa: E402
    AuditEvent,
    ProcessingRun,
    SourceDocument,
)
from document_intelligence.stores import (  # noqa: E402
    AuditEventsStore,
    DocumentsStore,
    ProcessingRunsStore,
    StoreError,
)


def _doc(doc_id: str, tenant: str, sha: str = "sha-1",
         mime_type: str = "text/csv") -> SourceDocument:
    return SourceDocument(
        id=doc_id,
        tenant_id=tenant,
        uploaded_by="u1",
        filename="a.csv",
        mime_type=mime_type,
        size_bytes=10,
        sha256=sha,
        storage_key=f"{tenant}/{doc_id}.bin",
        status="uploaded",
        context={},
        created_at="2026-01-01T00:00:00+00:00",
    )


# ---------------------------------------------------------------------------
# DocumentsStore: duplicate rejection
# ---------------------------------------------------------------------------
def test_duplicate_document_id_rejected():
    store = DocumentsStore()
    store.add(_doc("DOC-1", "t1"))
    with pytest.raises(StoreError, match="duplicate document id"):
        store.add(_doc("DOC-1", "t1"))


def test_duplicate_sha256_rejected_even_across_tenants():
    store = DocumentsStore()
    store.add(_doc("DOC-1", "t1", sha="same-sha"))
    with pytest.raises(StoreError, match="duplicate sha256"):
        store.add(_doc("DOC-2", "t2", sha="same-sha"))


def test_find_by_sha256_returns_original_doc():
    store = DocumentsStore()
    doc = _doc("DOC-1", "t1", sha="abc")
    store.add(doc)
    assert store.find_by_sha256("abc") is doc
    assert store.find_by_sha256("zzz") is None


def test_tenant_isolation_on_document_list():
    store = DocumentsStore()
    store.add(_doc("DOC-1", "t1", sha="sha-1"))
    store.add(_doc("DOC-2", "t2", sha="sha-2"))
    t1 = store.list_by_tenant("t1")
    t2 = store.list_by_tenant("t2")
    assert [d.id for d in t1] == ["DOC-1"]
    assert [d.id for d in t2] == ["DOC-2"]
    # Unknown tenant yields no results.
    assert store.list_by_tenant("t3") == []


def test_update_status_missing_doc_raises():
    store = DocumentsStore()
    store.add(_doc("DOC-1", "t1", sha="sha-1"))
    store.update_status("DOC-1", "accepted")
    assert store.get("DOC-1").status == "accepted"
    with pytest.raises(StoreError, match="document not found"):
        store.update_status("DOC-99", "accepted")


def test_count_reflects_total():
    store = DocumentsStore()
    assert store.count() == 0
    store.add(_doc("DOC-1", "t1", sha="sha-1"))
    store.add(_doc("DOC-2", "t2", sha="sha-2"))
    assert store.count() == 2


# ---------------------------------------------------------------------------
# ProcessingRunsStore
# ---------------------------------------------------------------------------
def _run(run_id: str, doc_id: str, tenant: str,
         run_number: int = 1) -> ProcessingRun:
    return ProcessingRun(
        id=run_id,
        document_id=doc_id,
        tenant_id=tenant,
        run_number=run_number,
        pipeline_version="1.0",
        status="pending",
        stages={},
        error_code=None,
        started_at="2026-01-01T00:00:00+00:00",
        completed_at=None,
    )


def test_run_numbering_is_monotonic_per_document():
    store = ProcessingRunsStore()
    store.add(_run("RUN-1", "DOC-1", "t1", 1))
    store.add(_run("RUN-2", "DOC-1", "t1", 2))
    assert store.next_run_number("DOC-1") == 3
    assert store.next_run_number("DOC-unknown") == 1


def test_runs_listed_by_tenant():
    store = ProcessingRunsStore()
    store.add(_run("RUN-1", "DOC-1", "t1"))
    store.add(_run("RUN-2", "DOC-2", "t2"))
    assert [r.id for r in store.list_by_tenant("t1")] == ["RUN-1"]
    assert [r.id for r in store.list_by_tenant("t2")] == ["RUN-2"]


def test_stage_update_missing_run_raises():
    store = ProcessingRunsStore()
    store.add(_run("RUN-1", "DOC-1", "t1"))
    store.update_stage("RUN-1", "security_check", "complete")
    assert store.get("RUN-1").stages["security_check"]["status"] == "complete"
    with pytest.raises(StoreError):
        store.update_stage("RUN-nope", "security_check", "complete")


# ---------------------------------------------------------------------------
# AuditEventsStore: append-only
# ---------------------------------------------------------------------------
def _audit(event_id: str, tenant: str, aggregate_id: str = "DOC-1") -> AuditEvent:
    return AuditEvent(
        id=event_id,
        event_type="document.uploaded",
        aggregate_type="document",
        aggregate_id=aggregate_id,
        tenant_id=tenant,
        actor_id="u1",
        actor_type="user",
        correlation_id="CORR-1",
        payload={"k": "v"},
        occurred_at="2026-01-01T00:00:00+00:00",
    )


def test_audit_is_append_only_and_chronological():
    store = AuditEventsStore()
    store.emit(_audit("AUD-1", "t1"))
    store.emit(_audit("AUD-2", "t1"))
    store.emit(_audit("AUD-3", "t2"))
    assert store.count() == 3
    events = store.list_by_tenant("t1")
    assert [e.id for e in events] == ["AUD-1", "AUD-2"]
    # No delete or mutation API exists: the list is the raw append order.
    assert store.last_event().id == "AUD-3"


def test_audit_filter_by_aggregate():
    store = AuditEventsStore()
    store.emit(_audit("AUD-1", "t1", aggregate_id="DOC-1"))
    store.emit(_audit("AUD-2", "t1", aggregate_id="DOC-2"))
    docs1 = store.list_by_aggregate("document", "DOC-1")
    assert [e.id for e in docs1] == ["AUD-1"]
    assert store.list_by_aggregate("change_set", "DOC-1") == []


def test_audit_bounded_eviction_keeps_most_recent():
    store = AuditEventsStore(max_events=2)
    for i in range(5):
        store.emit(_audit(f"AUD-{i}", "t1"))
    # Only the most recent 2 are retained.
    assert store.count() == 2
    assert [e.id for e in store.list_by_tenant("t1")] == ["AUD-3", "AUD-4"]
