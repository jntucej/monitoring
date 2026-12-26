"""Durable job queue for the document intelligence pipeline.

Provides:
- ``Job`` dataclass (job_id, document_id, run_id, task, attempt,
  max_attempts, correlation_id, created_at, lease_expires_at)
- ``JobStore`` protocol (enough surface for the queue)
- ``InMemoryJobStore`` (lease/heartbeat/retry, no external deps)
- ``PostgresJobStore`` (backed by the ``document_jobs`` table, uses
  ``SELECT ... FOR UPDATE SKIP LOCKED`` for leases on Postgres; the
  SQLite test path uses plain SELECT + status checks)
- ``JobQueue`` facade over any store

Behaviour:
- Exponential backoff with jitter between retries.
- Dead-letter state after ``max_attempts``.
- Idempotency keys: re-enqueueing with the same key returns the
  existing job instead of creating a new one.
- Cancellation: ``cancel(job_id)`` sets status to ``cancelled``.
- Crash recovery: ``recover()`` re-queues jobs whose leases have
  expired (called on worker startup).
"""
from __future__ import annotations

import random
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Protocol, runtime_checkable


def _utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _new_job_id() -> str:
    return f"JOB-{uuid.uuid4().hex[:12]}"


# ---------------------------------------------------------------------------
# Job dataclass
# ---------------------------------------------------------------------------
@dataclass
class Job:
    job_id: str
    document_id: str
    run_id: Optional[str]
    task: str
    attempt: int = 0
    max_attempts: int = 3
    correlation_id: str = ""
    idempotency_key: Optional[str] = None
    payload: Dict[str, Any] = field(default_factory=dict)
    status: str = "queued"  # queued|leased|running|dead|completed|cancelled
    lease_owner: Optional[str] = None
    lease_expires_at: Optional[str] = None
    next_run_at: Optional[str] = None
    last_error: Optional[str] = None
    created_at: str = field(default_factory=_utc_iso)
    updated_at: str = field(default_factory=_utc_iso)

    def to_dict(self) -> Dict[str, Any]:
        from dataclasses import asdict
        return asdict(self)


# ---------------------------------------------------------------------------
# Job store protocol
# ---------------------------------------------------------------------------
@runtime_checkable
class JobStore(Protocol):
    def enqueue(self, job: Job) -> Job: ...
    def find_by_idempotency(self, key: str) -> Optional[Job]: ...
    def get(self, job_id: str) -> Optional[Job]: ...
    def acquire_lease(
        self,
        owner: str,
        lease_seconds: float = 60.0,
        now: Optional[datetime] = None,
    ) -> Optional[Job]: ...
    def heartbeat(self, job_id: str, owner: str,
                  lease_seconds: float = 60.0) -> bool: ...
    def complete(self, job_id: str, owner: str,
                 result: Optional[Dict[str, Any]] = None) -> Job: ...
    def fail(self, job_id: str, owner: str, error: str) -> Job: ...
    def cancel(self, job_id: str) -> bool: ...
    def recover(self, now: Optional[datetime] = None) -> List[Job]: ...
    def list_by_document(self, document_id: str) -> List[Job]: ...
    def dead_jobs(self) -> List[Job]: ...


# ---------------------------------------------------------------------------
# Backoff helper
# ---------------------------------------------------------------------------
def backoff_delay(attempt: int, base: float = 1.0,
                  cap: float = 300.0) -> float:
    """Exponential backoff with jitter.

    Delay = min(cap, base * 2**attempt) * random.uniform(0.5, 1.0)
    """
    exp = min(cap, base * (2 ** max(0, attempt - 1)))
    return exp * random.uniform(0.5, 1.0)


def _dt_to_iso(dt: datetime) -> str:
    return dt.isoformat()


def _iso_to_dt(s: Optional[str]) -> Optional[datetime]:
    if not s:
        return None
    return datetime.fromisoformat(s)


def _now_iso() -> str:
    return _utc_iso()


# ---------------------------------------------------------------------------
# In-memory store
# ---------------------------------------------------------------------------
class InMemoryJobStore:
    """Process-local job store. Suitable for tests and single-process
    deployments; not durable across restarts."""

    def __init__(self) -> None:
        self._jobs: Dict[str, Job] = {}
        self._by_idempotency: Dict[str, str] = {}

    # -- write helpers ------------------------------------------------------
    def _touch(self, job: Job) -> None:
        job.updated_at = _now_iso()

    # -- protocol -----------------------------------------------------------
    def enqueue(self, job: Job) -> Job:
        if job.idempotency_key:
            existing_id = self._by_idempotency.get(job.idempotency_key)
            if existing_id:
                existing = self._jobs.get(existing_id)
                if existing is not None:
                    return existing
        self._jobs[job.job_id] = job
        if job.idempotency_key:
            self._by_idempotency[job.idempotency_key] = job.job_id
        return job

    def find_by_idempotency(self, key: str) -> Optional[Job]:
        job_id = self._by_idempotency.get(key)
        return self._jobs.get(job_id) if job_id else None

    def get(self, job_id: str) -> Optional[Job]:
        return self._jobs.get(job_id)

    def acquire_lease(self, owner: str, lease_seconds: float = 60.0,
                      now: Optional[datetime] = None) -> Optional[Job]:
        now = now or datetime.now(timezone.utc)
        now_iso = _dt_to_iso(now)
        for job in self._jobs.values():
            if job.status != "queued":
                continue
            # Respect scheduling window
            if job.next_run_at:
                next_dt = _iso_to_dt(job.next_run_at)
                if next_dt is not None and next_dt > now:
                    continue
            job.status = "leased"
            job.lease_owner = owner
            job.lease_expires_at = _dt_to_iso(
                now + timedelta(seconds=lease_seconds))
            self._touch(job)
            return job
        return None

    def heartbeat(self, job_id: str, owner: str,
                  lease_seconds: float = 60.0) -> bool:
        job = self._jobs.get(job_id)
        if job is None or job.lease_owner != owner:
            return False
        job.lease_expires_at = _dt_to_iso(
            datetime.now(timezone.utc) + timedelta(seconds=lease_seconds))
        self._touch(job)
        return True

    def complete(self, job_id: str, owner: str,
                 result: Optional[Dict[str, Any]] = None) -> Job:
        job = self._jobs.get(job_id)
        if job is None:
            raise KeyError(f"job not found: {job_id}")
        job.status = "completed"
        job.lease_owner = None
        job.lease_expires_at = None
        if result:
            job.payload.update(result)
        self._touch(job)
        return job

    def fail(self, job_id: str, owner: str, error: str) -> Job:
        job = self._jobs.get(job_id)
        if job is None:
            raise KeyError(f"job not found: {job_id}")
        job.attempt += 1
        job.last_error = error
        if job.attempt >= job.max_attempts:
            job.status = "dead"
            job.lease_owner = None
            job.lease_expires_at = None
        else:
            delay = backoff_delay(job.attempt)
            job.status = "queued"
            job.lease_owner = None
            job.lease_expires_at = None
            job.next_run_at = _dt_to_iso(
                datetime.now(timezone.utc) + timedelta(seconds=delay))
        self._touch(job)
        return job

    def cancel(self, job_id: str) -> bool:
        job = self._jobs.get(job_id)
        if job is None or job.status in ("completed", "dead", "cancelled"):
            return False
        job.status = "cancelled"
        job.lease_owner = None
        job.lease_expires_at = None
        self._touch(job)
        return True

    def recover(self, now: Optional[datetime] = None) -> List[Job]:
        now = now or datetime.now(timezone.utc)
        recovered: List[Job] = []
        for job in self._jobs.values():
            if job.status not in ("leased", "running"):
                continue
            exp = _iso_to_dt(job.lease_expires_at)
            if exp is not None and exp > now:
                continue
            # Lease expired: re-queue
            if job.attempt >= job.max_attempts:
                job.status = "dead"
            else:
                job.status = "queued"
                job.next_run_at = _now_iso()
            job.lease_owner = None
            job.lease_expires_at = None
            self._touch(job)
            recovered.append(job)
        return recovered

    def list_by_document(self, document_id: str) -> List[Job]:
        return [j for j in self._jobs.values()
                if j.document_id == document_id]

    def dead_jobs(self) -> List[Job]:
        return [j for j in self._jobs.values() if j.status == "dead"]


# ---------------------------------------------------------------------------
# Postgres-backed store
# ---------------------------------------------------------------------------
class PostgresJobStore:
    """Job store backed by the ``document_jobs`` table.

    Lease acquisition uses ``SELECT ... FOR UPDATE SKIP LOCKED`` on
    Postgres so concurrent workers don't block each other; on SQLite
    the fallback is a plain SELECT ordered by ``next_run_at`` with a
    status check. The store operates on a session passed per-call so
    it can share the repository's session factory.
    """

    def __init__(self, session_factory: Any) -> None:
        """``session_factory`` is a callable returning a SQLAlchemy
        session (e.g. ``sessionmaker(...)(  )``). Each call opens a
        fresh session for a unit of work."""
        self._session = session_factory

    def _row_to_job(self, row) -> Job:
        return Job(
            job_id=row.id,
            document_id=row.document_id,
            run_id=row.run_id,
            task=row.task,
            attempt=row.attempt,
            max_attempts=row.max_attempts,
            correlation_id=row.correlation_id,
            idempotency_key=row.idempotency_key,
            payload=row.payload or {},
            status=row.status,
            lease_owner=row.lease_owner,
            lease_expires_at=row.lease_expires_at,
            next_run_at=row.next_run_at,
            last_error=row.last_error,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )

    def _job_to_row(self, job: Job, row=None):
        from .pg_models import DocumentJobRow
        if row is None:
            row = DocumentJobRow(id=job.job_id)
        row.document_id = job.document_id
        row.run_id = job.run_id
        row.task = job.task
        row.attempt = job.attempt
        row.max_attempts = job.max_attempts
        row.correlation_id = job.correlation_id
        row.idempotency_key = job.idempotency_key
        row.payload = job.payload or None
        row.status = job.status
        row.lease_owner = job.lease_owner
        row.lease_expires_at = job.lease_expires_at
        row.next_run_at = job.next_run_at
        row.last_error = job.last_error
        row.created_at = job.created_at
        row.updated_at = job.updated_at
        return row

    def enqueue(self, job: Job) -> Job:
        from .pg_models import DocumentJobRow
        from sqlalchemy import select
        s = self._session()
        with s, s.begin():
            if job.idempotency_key:
                existing = s.execute(
                    select(DocumentJobRow)
                    .where(DocumentJobRow.idempotency_key ==
                           job.idempotency_key)
                ).scalar_one_or_none()
                if existing is not None:
                    return self._row_to_job(existing)
            row = self._job_to_row(job)
            s.add(row)
        return job

    def find_by_idempotency(self, key: str) -> Optional[Job]:
        from .pg_models import DocumentJobRow
        from sqlalchemy import select
        s = self._session()
        with s:
            row = s.execute(
                select(DocumentJobRow)
                .where(DocumentJobRow.idempotency_key == key)
            ).scalar_one_or_none()
            return self._row_to_job(row) if row else None

    def get(self, job_id: str) -> Optional[Job]:
        from .pg_models import DocumentJobRow
        s = self._session()
        with s:
            row = s.get(DocumentJobRow, job_id)
            return self._row_to_job(row) if row else None

    def acquire_lease(self, owner: str, lease_seconds: float = 60.0,
                      now: Optional[datetime] = None) -> Optional[Job]:
        from .pg_models import DocumentJobRow
        from sqlalchemy import select
        now = now or datetime.now(timezone.utc)
        now_iso = _dt_to_iso(now)
        lease_iso = _dt_to_iso(now + timedelta(seconds=lease_seconds))
        s = self._session()
        with s, s.begin():
            q = (
                select(DocumentJobRow)
                .where(
                    DocumentJobRow.status == "queued",
                    DocumentJobRow.next_run_at.is_(None)
                    | (DocumentJobRow.next_run_at <= now_iso),
                )
                .order_by(DocumentJobRow.next_run_at)
                .limit(1)
            )
            if s.get_bind().dialect.name == "postgresql":
                q = q.with_for_update(skip_locked=True)
            row = s.execute(q).scalars().first()
            if row is None:
                return None
            row.status = "leased"
            row.lease_owner = owner
            row.lease_expires_at = lease_iso
            row.updated_at = now_iso
            # Convert while still inside the session so the ORM row stays
            # bound (avoids DetachedInstanceError on lazy attributes).
            return self._row_to_job(row)

    def heartbeat(self, job_id: str, owner: str,
                  lease_seconds: float = 60.0) -> bool:
        from .pg_models import DocumentJobRow
        from sqlalchemy import update
        s = self._session()
        now_iso = _now_iso()
        new_expiry = _dt_to_iso(
            datetime.now(timezone.utc) + timedelta(seconds=lease_seconds))
        with s, s.begin():
            res = s.execute(
                update(DocumentJobRow)
                .where(
                    DocumentJobRow.id == job_id,
                    DocumentJobRow.lease_owner == owner,
                    DocumentJobRow.status.in_(["leased", "running"]),
                )
                .values(lease_expires_at=new_expiry, updated_at=now_iso)
            )
            return res.rowcount > 0

    def complete(self, job_id: str, owner: str,
                 result: Optional[Dict[str, Any]] = None) -> Job:
        from .pg_models import DocumentJobRow
        from sqlalchemy import select
        s = self._session()
        now_iso = _now_iso()
        with s, s.begin():
            row = s.execute(
                select(DocumentJobRow).where(DocumentJobRow.id == job_id)
            ).scalars().one()
            row.status = "completed"
            row.lease_owner = None
            row.lease_expires_at = None
            row.updated_at = now_iso
            if result:
                merged = dict(row.payload or {})
                merged.update(result)
                row.payload = merged
            return self._row_to_job(row)

    def fail(self, job_id: str, owner: str, error: str) -> Job:
        ...

    def fail(self, job_id: str, owner: str, error: str) -> Job:
        from .pg_models import DocumentJobRow
        from sqlalchemy import update, select
        s = self._session()
        now = datetime.now(timezone.utc)
        now_iso = _now_iso()
        with s, s.begin():
            row = s.execute(
                select(DocumentJobRow).where(DocumentJobRow.id == job_id)
            ).scalars().one()
            row.attempt += 1
            row.last_error = error
            if row.attempt >= row.max_attempts:
                row.status = "dead"
                row.lease_owner = None
                row.lease_expires_at = None
            else:
                delay = backoff_delay(row.attempt)
                row.status = "queued"
                row.lease_owner = None
                row.lease_expires_at = None
                row.next_run_at = _dt_to_iso(
                    now + timedelta(seconds=delay))
            # Convert while still inside the session so the ORM row stays
            # bound (avoids DetachedInstanceError on lazy attributes).
            return self._row_to_job(row)

    def cancel(self, job_id: str) -> bool:
        from .pg_models import DocumentJobRow
        from sqlalchemy import update
        s = self._session()
        with s, s.begin():
            res = s.execute(
                update(DocumentJobRow)
                .where(
                    DocumentJobRow.id == job_id,
                    DocumentJobRow.status.in_(
                        ["queued", "leased", "running"]),
                )
                .values(status="cancelled", lease_owner=None,
                        lease_expires_at=None,
                        updated_at=_now_iso())
            )
            return res.rowcount > 0

    def recover(self, now: Optional[datetime] = None) -> List[Job]:
        from .pg_models import DocumentJobRow
        from sqlalchemy import select, update
        s = self._session()
        now = now or datetime.now(timezone.utc)
        now_iso = _dt_to_iso(now)
        recovered: List[Job] = []
        with s, s.begin():
            rows = s.execute(
                select(DocumentJobRow)
                .where(
                    DocumentJobRow.status.in_(["leased", "running"]),
                    DocumentJobRow.lease_expires_at.isnot(None),
                    DocumentJobRow.lease_expires_at <= now_iso,
                )
            ).scalars().all()
            for row in rows:
                if row.attempt >= row.max_attempts:
                    row.status = "dead"
                else:
                    row.status = "queued"
                    row.next_run_at = now_iso
                row.lease_owner = None
                row.lease_expires_at = None
                row.updated_at = now_iso
                recovered.append(self._row_to_job(row))
        return recovered

    def list_by_document(self, document_id: str) -> List[Job]:
        from .pg_models import DocumentJobRow
        from sqlalchemy import select
        s = self._session()
        with s:
            rows = s.execute(
                select(DocumentJobRow)
                .where(DocumentJobRow.document_id == document_id)
                .order_by(DocumentJobRow.created_at)
            ).scalars().all()
            return [self._row_to_job(r) for r in rows]

    def dead_jobs(self) -> List[Job]:
        from .pg_models import DocumentJobRow
        from sqlalchemy import select
        s = self._session()
        with s:
            rows = s.execute(
                select(DocumentJobRow).where(DocumentJobRow.status == "dead")
            ).scalars().all()
            return [self._row_to_job(r) for r in rows]


# ---------------------------------------------------------------------------
# JobQueue facade
# ---------------------------------------------------------------------------
class JobQueue:
    """High-level queue API used by the orchestrator.

    Parameters
    ----------
    store : JobStore
        Backing store (in-memory or Postgres).
    backoff_base, backoff_cap : float
        Retry backoff parameters (seconds).
    """

    def __init__(self, store: JobStore,
                 backoff_base: float = 1.0,
                 backoff_cap: float = 300.0,
                 lease_seconds: float = 60.0) -> None:
        self.store = store
        self._backoff_base = backoff_base
        self._backoff_cap = backoff_cap
        self._lease_seconds = lease_seconds

    # -- enqueue ------------------------------------------------------------
    def new_job(
        self,
        document_id: str,
        task: str,
        run_id: Optional[str] = None,
        correlation_id: str = "",
        idempotency_key: Optional[str] = None,
        max_attempts: int = 3,
        payload: Optional[Dict[str, Any]] = None,
    ) -> Job:
        """Create and enqueue a job. Returns the enqueued job (may be
        an existing one when the idempotency key matches)."""
        job = Job(
            job_id=_new_job_id(),
            document_id=document_id,
            run_id=run_id,
            task=task,
            max_attempts=max_attempts,
            correlation_id=correlation_id,
            idempotency_key=idempotency_key,
            payload=payload or {},
        )
        return self.store.enqueue(job)

    # -- lease / run --------------------------------------------------------
    def acquire(self, owner: str,
                now: Optional[datetime] = None) -> Optional[Job]:
        return self.store.acquire_lease(owner, self._lease_seconds, now)

    def heartbeat(self, job: Job, owner: str) -> bool:
        return self.store.heartbeat(job.job_id, owner, self._lease_seconds)

    def mark_complete(self, job: Job, owner: str,
                      result: Optional[Dict[str, Any]] = None) -> Job:
        return self.store.complete(job.job_id, owner, result)

    def mark_failed(self, job: Job, owner: str, error: str) -> Job:
        return self.store.fail(job.job_id, owner, error)

    # -- lifecycle ----------------------------------------------------------
    def cancel(self, job_id: str) -> bool:
        return self.store.cancel(job_id)

    def recover(self, now: Optional[datetime] = None) -> List[Job]:
        return self.store.recover(now)

    def get(self, job_id: str) -> Optional[Job]:
        return self.store.get(job_id)

    def list_by_document(self, document_id: str) -> List[Job]:
        return self.store.list_by_document(document_id)

    def dead_jobs(self) -> List[Job]:
        return self.store.dead_jobs()


# ---------------------------------------------------------------------------
# Backoff module-level helpers (re-exported for tests)
# ---------------------------------------------------------------------------
__all__ = [
    "Job",
    "JobStore",
    "InMemoryJobStore",
    "PostgresJobStore",
    "JobQueue",
    "backoff_delay",
]
