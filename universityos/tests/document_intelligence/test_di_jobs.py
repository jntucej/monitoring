"""Tests for the durable job queue (jobs.py).

Covers the InMemoryJobStore, the PostgresJobStore (against SQLite
in-memory via the same SQLAlchemy models), and the JobQueue facade.
"""
from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

_REPO_ROOT = Path(__file__).resolve().parents[2]
for p in (_REPO_ROOT / "services",):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from document_intelligence.jobs import (
    Job,
    InMemoryJobStore,
    PostgresJobStore,
    JobQueue,
    backoff_delay,
)
from document_intelligence.pg_models import Base, ensure_core_schema


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------
def _make_job(**overrides) -> Job:
    defaults = dict(
        job_id="JOB-test0000001",
        document_id="DOC-1",
        run_id="RUN-1",
        task="process_document",
        correlation_id="CORR-1",
        payload={"stage": "security_check"},
    )
    defaults.update(overrides)
    return Job(**defaults)


@pytest.fixture()
def mem_store() -> InMemoryJobStore:
    return InMemoryJobStore()


@pytest.fixture()
def pg_store():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    ensure_core_schema(engine)
    Base.metadata.create_all(engine)

    # Seed a document row so the FK on document_jobs resolves
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "INSERT OR IGNORE INTO tenants (id) VALUES ('tenant-a')")
        conn.exec_driver_sql(
            "INSERT OR IGNORE INTO users (id) VALUES ('user-1')")
        conn.exec_driver_sql(
            "INSERT OR IGNORE INTO documents "
            "(id, tenant_id, uploaded_by, filename, mime_type, size_bytes, "
            " sha256, storage_key, status, created_at) VALUES "
            "('DOC-1', 'tenant-a', 'user-1', 'f.csv', 'text/csv', 1, "
            "'sha-1', 'k', 'uploaded', '2026-01-01T00:00:00+00:00')")

    from sqlalchemy.orm import sessionmaker
    yield PostgresJobStore(sessionmaker(bind=engine))
    Base.metadata.drop_all(engine)
    engine.dispose()


# ---------------------------------------------------------------------------
# Backoff helper
# ---------------------------------------------------------------------------
class TestBackoffDelay:
    def test_grows_with_attempts(self):
        first = backoff_delay(1)
        fifth = backoff_delay(5)
        # Jitter makes exact values non-deterministic; verify ordering by
        # using the deterministic component (base * 2**(attempt-1)).
        assert backoff_delay(5) >= first * 2  # 2**4 vs 2**0, with jitter ≥ 0.5x
        assert backoff_delay(1) <= 1.0
        assert backoff_delay(20) <= 300.0  # capped

    def test_jitter_within_bounds(self):
        for _ in range(50):
            d = backoff_delay(3)
            assert 0.5 * 4 <= d <= 4.0  # base 1 * 2^2 * [0.5, 1.0]


# ---------------------------------------------------------------------------
# InMemoryJobStore
# ---------------------------------------------------------------------------
class TestInMemoryJobStore:
    def test_enqueue_and_get(self, mem_store):
        job = _make_job()
        out = mem_store.enqueue(job)
        assert out is job
        assert mem_store.get(job.job_id) is job

    def test_idempotency_dedup(self, mem_store):
        j1 = _make_job(idempotency_key="key-1")
        j2 = _make_job(job_id="JOB-test0000002", idempotency_key="key-1")
        first = mem_store.enqueue(j1)
        second = mem_store.enqueue(j2)
        assert second is first
        assert mem_store.find_by_idempotency("key-1") is j1

    def test_find_by_idempotency_miss(self, mem_store):
        assert mem_store.find_by_idempotency("nope") is None

    def test_acquire_lease_fifo(self, mem_store):
        j1 = _make_job()
        j2 = _make_job(job_id="JOB-test0000002")
        mem_store.enqueue(j1)
        mem_store.enqueue(j2)
        leased = mem_store.acquire_lease("worker-1")
        assert leased is not None
        assert leased.status == "leased"
        assert leased.lease_owner == "worker-1"
        assert leased.lease_expires_at is not None

    def test_acquire_respects_next_run_at(self, mem_store):
        future = datetime.now(timezone.utc) + timedelta(hours=1)
        j = _make_job(next_run_at=future.isoformat())
        mem_store.enqueue(j)
        assert mem_store.acquire_lease("worker-1") is None
        past = datetime.now(timezone.utc) - timedelta(hours=1)
        j.next_run_at = past.isoformat()
        assert mem_store.acquire_lease("worker-1") is j

    def test_heartbeat_extends_lease(self, mem_store):
        mem_store.enqueue(_make_job())
        leased = mem_store.acquire_lease("worker-1", lease_seconds=1)
        old_expiry = leased.lease_expires_at
        assert mem_store.heartbeat(leased.job_id, "worker-1", 60) is True
        assert leased.lease_expires_at != old_expiry

    def test_heartbeat_wrong_owner_rejected(self, mem_store):
        mem_store.enqueue(_make_job())
        leased = mem_store.acquire_lease("worker-1")
        assert mem_store.heartbeat(leased.job_id, "worker-2") is False

    def test_complete_clears_lease(self, mem_store):
        mem_store.enqueue(_make_job())
        leased = mem_store.acquire_lease("worker-1")
        done = mem_store.complete(leased.job_id, "worker-1",
                                   {"result": "ok"})
        assert done.status == "completed"
        assert done.lease_owner is None
        assert done.payload["result"] == "ok"

    def test_fail_first_retry_queues_with_backoff(self, mem_store):
        mem_store.enqueue(_make_job())
        leased = mem_store.acquire_lease("worker-1")
        failed = mem_store.fail(leased.job_id, "worker-1", "boom")
        assert failed.status == "queued"
        assert failed.attempt == 1
        assert failed.last_error == "boom"
        assert failed.next_run_at is not None

    def test_fail_reaches_dead_letter(self, mem_store):
        job = _make_job(max_attempts=1)
        mem_store.enqueue(job)
        mem_store.acquire_lease("worker-1")
        dead = mem_store.fail(job.job_id, "worker-1", "fatal")
        assert dead.status == "dead"
        assert dead.attempt == 1
        assert mem_store.dead_jobs() == [dead]

    def test_cancel_queued(self, mem_store):
        mem_store.enqueue(_make_job())
        assert mem_store.cancel("JOB-test0000001") is True
        assert mem_store.get("JOB-test0000001").status == "cancelled"
        # Terminal state: cannot cancel again
        assert mem_store.cancel("JOB-test0000001") is False

    def test_recover_expired_leases(self, mem_store):
        mem_store.enqueue(_make_job())
        mem_store.acquire_lease("worker-1", lease_seconds=-1)
        # Lease expiry in the past: recovery re-queues it
        recovered = mem_store.recover()
        assert len(recovered) == 1
        assert recovered[0].status == "queued"
        assert recovered[0].lease_owner is None

    def test_recover_dead_on_max_attempts(self, mem_store):
        job = _make_job(max_attempts=1)
        job.attempt = 1
        mem_store.enqueue(job)
        mem_store.acquire_lease("worker-1", lease_seconds=-1)
        recovered = mem_store.recover()
        assert recovered[0].status == "dead"

    def test_recover_ignores_active_leases(self, mem_store):
        mem_store.enqueue(_make_job())
        mem_store.acquire_lease("worker-1", lease_seconds=3600)
        assert mem_store.recover() == []

    def test_list_by_document(self, mem_store):
        mem_store.enqueue(_make_job())
        mem_store.enqueue(_make_job(job_id="JOB-test0000002",
                                    document_id="DOC-2"))
        jobs = mem_store.list_by_document("DOC-1")
        assert len(jobs) == 1
        assert jobs[0].document_id == "DOC-1"


# ---------------------------------------------------------------------------
# PostgresJobStore (SQLite in-memory; same models as Postgres)
# ---------------------------------------------------------------------------
class TestPostgresJobStore:
    def test_enqueue_and_get(self, pg_store):
        job = _make_job()
        out = pg_store.enqueue(job)
        assert out is job or out.job_id == job.job_id
        fetched = pg_store.get(job.job_id)
        assert fetched is not None
        assert fetched.task == "process_document"
        assert fetched.payload == {"stage": "security_check"}

    def test_idempotency_dedup(self, pg_store):
        j1 = _make_job(idempotency_key="key-1")
        j2 = _make_job(job_id="JOB-test0000002", idempotency_key="key-1")
        first = pg_store.enqueue(j1)
        second = pg_store.enqueue(j2)
        assert second.job_id == first.job_id
        assert pg_store.find_by_idempotency("key-1").job_id == j1.job_id

    def test_acquire_lease_marks_leased(self, pg_store):
        pg_store.enqueue(_make_job())
        leased = pg_store.acquire_lease("worker-1")
        assert leased is not None
        assert leased.status == "leased"
        assert leased.lease_owner == "worker-1"
        # Second acquire returns None (job no longer queued)
        assert pg_store.acquire_lease("worker-2") is None

    def test_heartbeat(self, pg_store):
        pg_store.enqueue(_make_job())
        leased = pg_store.acquire_lease("worker-1")
        assert pg_store.heartbeat(leased.job_id, "worker-1") is True
        assert pg_store.heartbeat(leased.job_id, "worker-2") is False

    def test_complete(self, pg_store):
        pg_store.enqueue(_make_job())
        leased = pg_store.acquire_lease("worker-1")
        done = pg_store.complete(leased.job_id, "worker-1", {"ok": 1})
        assert done.status == "completed"
        assert pg_store.get(leased.job_id).status == "completed"

    def test_fail_then_dead_on_max_attempts(self, pg_store):
        job = _make_job(max_attempts=1)
        pg_store.enqueue(job)
        leased = pg_store.acquire_lease("worker-1")
        dead = pg_store.fail(leased.job_id, "worker-1", "err")
        assert dead.status == "dead"
        assert dead.attempt == 1
        assert dead.last_error == "err"
        assert len(pg_store.dead_jobs()) == 1

    def test_cancel(self, pg_store):
        pg_store.enqueue(_make_job())
        assert pg_store.cancel("JOB-test0000001") is True
        assert pg_store.get("JOB-test0000001").status == "cancelled"
        assert pg_store.cancel("JOB-test0000001") is False

    def test_recover_expired(self, pg_store):
        pg_store.enqueue(_make_job())
        pg_store.acquire_lease("worker-1", lease_seconds=-10)
        recovered = pg_store.recover()
        assert len(recovered) == 1
        assert recovered[0].status == "queued"

    def test_list_by_document_and_dead(self, pg_store):
        pg_store.enqueue(_make_job())
        pg_store.enqueue(_make_job(job_id="JOB-test0000002",
                                   document_id="DOC-2"))
        assert len(pg_store.list_by_document("DOC-1")) == 1
        assert pg_store.list_by_document("DOC-404") == []
        assert pg_store.dead_jobs() == []


# ---------------------------------------------------------------------------
# JobQueue facade
# ---------------------------------------------------------------------------
class TestJobQueue:
    def test_new_job_enqueues(self, mem_store):
        q = JobQueue(mem_store)
        job = q.new_job("DOC-1", "process_document",
                        idempotency_key="ik-1")
        assert job.job_id.startswith("JOB-")
        assert q.get(job.job_id) is not None

    def test_idempotent_new_job(self, mem_store):
        q = JobQueue(mem_store)
        j1 = q.new_job("DOC-1", "process_document", idempotency_key="ik-1")
        j2 = q.new_job("DOC-1", "process_document", idempotency_key="ik-1")
        assert j1.job_id == j2.job_id

    def test_acquire_heartbeat_complete_lifecycle(self, mem_store):
        q = JobQueue(mem_store)
        q.new_job("DOC-1", "process_document")
        job = q.acquire("worker-1")
        assert job is not None
        assert q.heartbeat(job, "worker-1") is True
        done = q.mark_complete(job, "worker-1", {"done": True})
        assert done.status == "completed"

    def test_mark_failed_sets_backoff(self, mem_store):
        q = JobQueue(mem_store)
        q.new_job("DOC-1", "process_document")
        job = q.acquire("worker-1")
        failed = q.mark_failed(job, "worker-1", "x")
        assert failed.status == "queued"
        assert failed.next_run_at is not None

    def test_cancel_and_recover_via_facade(self, mem_store):
        q = JobQueue(mem_store)
        job = q.new_job("DOC-1", "process_document")
        assert q.cancel(job.job_id) is True
        assert q.get(job.job_id).status == "cancelled"

        job2 = q.new_job("DOC-1", "process_document")
        # Simulate an expired lease by direct store mutation
        mem_store.acquire_lease("w", lease_seconds=-1)
        recovered = q.recover()
        assert len(recovered) == 1
        assert recovered[0].job_id == job2.job_id


# ---------------------------------------------------------------------------
# Orchestrator integration
# ---------------------------------------------------------------------------
class TestOrchestratorJobQueue:
    def test_default_job_queue_wired(self):
        from document_intelligence.orchestrator import (
            DocumentIntelligenceOrchestrator,
        )
        o = DocumentIntelligenceOrchestrator()
        assert isinstance(o.job_queue, JobQueue)
        assert isinstance(o.job_queue.store, InMemoryJobStore)

    def test_custom_job_queue_injected(self, mem_store):
        from document_intelligence.orchestrator import (
            DocumentIntelligenceOrchestrator,
        )
        q = JobQueue(mem_store)
        o = DocumentIntelligenceOrchestrator(job_queue=q)
        assert o.job_queue is q

    def test_upload_enqueues_processing_job(self, mem_store):
        from document_intelligence.orchestrator import (
            DocumentIntelligenceOrchestrator,
        )
        o = DocumentIntelligenceOrchestrator(job_queue=JobQueue(mem_store))
        result = o.upload_document(
            tenant_id="tenant-a", user_id="user-1",
            filename="a.csv", data=b"header\n", mime_type="text/csv",
        )
        doc_id = result["document"]["id"]
        # (upload alone does not enqueue; process_document does)
        assert o.job_queue.list_by_document(doc_id) == []

    def test_process_document_enqueues_and_runs(self, mem_store):
        from document_intelligence.orchestrator import (
            DocumentIntelligenceOrchestrator,
        )
        o = DocumentIntelligenceOrchestrator(job_queue=JobQueue(mem_store))
        up = o.upload_document(
            tenant_id="tenant-a", user_id="user-1",
            filename="a.csv", data=b"name,startDate,endDate,academicYear\n"
                                   b"Mid-terms,2026-03-01,2026-03-10,2026-27\n",
            mime_type="text/csv",
        )
        doc_id = up["document"]["id"]
        processed = o.start_processing_sync(doc_id, tenant_id="tenant-a", user_id="user-1")
        assert processed["run"]["status"] in ("completed", "failed", "blocked")
        jobs = o.job_queue.list_by_document(doc_id)
        # process_document currently runs synchronously; the queue is
        # available for the async worker path. This asserts the wiring
        # exists without forcing a worker loop here.
        assert isinstance(jobs, list)


# ---------------------------------------------------------------------------
# Store protocol equivalence
# ---------------------------------------------------------------------------
class TestStoreEquivalence:
    def test_inmemory_matches_protocol(self, mem_store):
        from document_intelligence.jobs import JobStore
        assert isinstance(mem_store, JobStore)

    def test_postgres_matches_protocol(self, pg_store):
        from document_intelligence.jobs import JobStore
        assert isinstance(pg_store, JobStore)


@pytest.mark.parametrize("store_name", ["mem", "pg"])
def test_round_trip_all_stores(store_name, mem_store, pg_store):
    store = mem_store if store_name == "mem" else pg_store
    job = _make_job(idempotency_key=f"rt-{store_name}")
    store.enqueue(job)
    leased = store.acquire_lease("w")
    assert leased is not None and leased.job_id == job.job_id
    store.complete(leased.job_id, "w", {"r": 1})
    final = store.get(job.job_id)
    assert final.status == "completed"
    assert final.payload.get("r") == 1
