"""SQL-backed store implementations for the Document Intelligence engine.

These classes mirror the public method signatures of the in-memory stores
in ``stores.py`` so the orchestrator (and its engines) can be swapped to
use a real database via a StoreAdapter-style composition. They inherit
from the in-memory stores, so any method that is not overridden still
works against memory (useful for hybrid deployments), and
``DocumentIntelligenceStores``-style composition is unchanged.

Connection string
-----------------
The engine is built with ``create_engine`` from the first set value of
the environment variables ``UOS_DATABASE_URL`` then ``DATABASE_URL``.
For tests, construct with an explicit engine (SQLite in-memory) and
``Base.metadata.create_all``.

No existing in-memory store code is modified: this module is an
alternative backend, not a replacement.
"""
from __future__ import annotations

import os
from typing import Any, Dict, List, Optional

from sqlalchemy import create_engine, func, select, update
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from .contracts import (
    ApprovalRequest,
    AuditEvent,
    ChangeSet,
    EvidenceRecord,
    ExecutionOperation,
    ExecutionRun,
    ExtractionArtifact,
    IntelligenceResult,
    LLMProviderConfig,
    ModuleRegistration,
    ProcessingEvent,
    ProcessingRun,
    ProposedOperation,
    SourceDocument,
    ValidationFinding,
)
from .pg_models import (
    ALL_MODELS,
    Base,
    ApprovalPolicyRow,
    ApprovalPolicyVersionRow,
    ApprovalRequestRow,
    ChangeSetRow,
    Document,
    DocumentEvidenceRow,
    DocumentJobRow,
    ExecutionCompensationRow,
    ExecutionOperationRow,
    ExecutionRunRow,
    ExtractionArtifactRow,
    IntelligenceAuditEvent,
    IntelligenceResultRow,
    LLMProviderConfigRow,
    LLMUsageRecordRow,
    ModuleFieldRegistryRow,
    ModuleSchemaRegistryRow,
    ModuleValidationRulesRow,
    ProposedOperationRow,
    ProcessingEventRow,
    ProcessingRunRow,
    ValidationFindingRow,
    ensure_core_schema,
)
from .stores import (
    ApprovalsStore,
    AuditEventsStore,
    ChangeSetsStore,
    DocumentsStore,
    ExecutionsStore,
    ExtractionArtifactsStore,
    IntelligenceResultsStore,
    ModuleRegistryStore,
    ProcessingEventsStore,
    ProvidersStore,
    StoreError,
    ValidationFindingsStore,
    EvidenceStore,
)


def database_url() -> str:
    """Resolve the connection string from environment.

    ``UOS_DATABASE_URL`` takes precedence over ``DATABASE_URL``.
    """
    return (
        os.environ.get("UOS_DATABASE_URL")
        or os.environ.get("DATABASE_URL")
        or "postgresql://uos:uos@localhost:5432/uos"
    )


def _session_factory(engine: Engine) -> sessionmaker:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def _session_for(engine: Engine) -> Session:
    """Return a fresh session with a clean identity map.

    With StaticPool every session on the same SQLite connection shares
    the DB, but each session has its own identity map. Creating a new
    session for each call keeps the identity map fresh and prevents
    duplicate-PK errors when a logical row is re-inserted with a
    different surrogate id."""
    return _session_factory(engine)()


# ---------------------------------------------------------------------------
# Row <-> domain object converters
# ---------------------------------------------------------------------------
def _doc_to_domain(row: Document) -> SourceDocument:
    return SourceDocument(
        id=row.id,
        tenant_id=row.tenant_id,
        uploaded_by=row.uploaded_by,
        filename=row.filename,
        mime_type=row.mime_type,
        size_bytes=row.size_bytes,
        sha256=row.sha256,
        storage_key=row.storage_key,
        status=row.status,
        context=row.context or {},
        created_at=row.created_at,
        page_count=row.page_count,
        retention_days=row.retention_days,
        expires_at=row.expires_at,
    )


def _doc_from_domain(doc: SourceDocument) -> Document:
    return Document(
        id=doc.id,
        tenant_id=doc.tenant_id,
        uploaded_by=doc.uploaded_by,
        filename=doc.filename,
        mime_type=doc.mime_type,
        size_bytes=doc.size_bytes,
        sha256=doc.sha256,
        storage_key=doc.storage_key,
        status=doc.status,
        context=doc.context or None,
        created_at=doc.created_at,
        page_count=doc.page_count,
        retention_days=doc.retention_days,
        expires_at=doc.expires_at,
    )


def _run_to_domain(row: ProcessingRunRow) -> ProcessingRun:
    return ProcessingRun(
        id=row.id,
        document_id=row.document_id,
        tenant_id=row.tenant_id,
        run_number=row.run_number,
        pipeline_version=row.pipeline_version,
        status=row.status,
        stages=row.stages or {},
        error_code=row.error_code,
        started_at=row.started_at,
        completed_at=row.completed_at,
        correlation_id=row.correlation_id,
    )


def _run_from_domain(run: ProcessingRun) -> ProcessingRunRow:
    return ProcessingRunRow(
        id=run.id,
        document_id=run.document_id,
        tenant_id=run.tenant_id,
        run_number=run.run_number,
        pipeline_version=run.pipeline_version,
        status=run.status,
        stages=run.stages or None,
        error_code=run.error_code,
        started_at=run.started_at,
        completed_at=run.completed_at,
        correlation_id=run.correlation_id,
    )


def _artifact_to_domain(row: ExtractionArtifactRow) -> ExtractionArtifact:
    return ExtractionArtifact(
        id=row.id,
        processing_run_id=row.processing_run_id,
        document_id=row.document_id,
        page_number=row.page_number,
        artifact_type=row.artifact_type,
        content=row.content,
        content_hash=row.content_hash,
        storage_key=row.storage_key,
    )


def _artifact_from_domain(a: ExtractionArtifact) -> ExtractionArtifactRow:
    return ExtractionArtifactRow(
        id=a.id,
        processing_run_id=a.processing_run_id,
        document_id=a.document_id,
        page_number=a.page_number,
        artifact_type=a.artifact_type,
        content=a.content if isinstance(a.content, (dict, list, str, int, float, bool)) or a.content is None else a,
        content_hash=a.content_hash,
        storage_key=a.storage_key,
    )


def _intel_to_domain(row: IntelligenceResultRow) -> IntelligenceResult:
    return IntelligenceResult(
        id=row.id,
        processing_run_id=row.processing_run_id,
        document_id=row.document_id,
        provider=row.provider,
        model=row.model,
        prompt_version=row.prompt_version,
        task=row.task,
        result_json=row.result_json or {},
        status=row.status,
        confidence=row.confidence,
        usage=row.usage or {},
        latency_ms=row.latency_ms,
        created_at=row.created_at,
    )


def _intel_from_domain(r: IntelligenceResult) -> IntelligenceResultRow:
    return IntelligenceResultRow(
        id=r.id,
        processing_run_id=r.processing_run_id,
        document_id=r.document_id,
        provider=r.provider,
        model=r.model,
        prompt_version=r.prompt_version,
        task=r.task,
        result_json=r.result_json or None,
        status=r.status,
        confidence=r.confidence,
        usage=r.usage or None,
        latency_ms=r.latency_ms,
        created_at=r.created_at,
    )


def _finding_to_domain(row: ValidationFindingRow) -> ValidationFinding:
    return ValidationFinding(
        id=row.id,
        processing_run_id=row.processing_run_id,
        document_id=row.document_id,
        rule_id=row.rule_id,
        severity=row.severity,
        field_path=row.field_path,
        result=row.result,
        message=row.message,
        evidence_ref=row.evidence_ref,
        resolved=row.resolved,
    )


def _finding_from_domain(f: ValidationFinding) -> ValidationFindingRow:
    return ValidationFindingRow(
        id=f.id,
        processing_run_id=f.processing_run_id,
        document_id=f.document_id,
        rule_id=f.rule_id,
        severity=f.severity,
        field_path=f.field_path,
        result=f.result,
        message=f.message,
        evidence_ref=f.evidence_ref,
        resolved=f.resolved,
    )


def _ops_to_domain(rows: List[ProposedOperationRow]) -> List[ProposedOperation]:
    return [
        ProposedOperation(
            id=r.id,
            change_set_id=r.change_set_id,
            target_module=r.target_module,
            target_entity=r.target_entity,
            operation_type=r.operation_type,
            target_id=r.target_id,
            before_json=r.before_json,
            after_json=r.after_json or {},
            evidence_refs=r.evidence_refs or [],
            validation_status=r.validation_status,
            risk_level=r.risk_level,
            status=r.status,
        )
        for r in rows
    ]


def _cs_to_domain(row: ChangeSetRow, ops: List[ProposedOperationRow]) -> ChangeSet:
    return ChangeSet(
        id=row.id,
        document_id=row.document_id,
        tenant_id=row.tenant_id,
        target_module=row.target_module,
        version=row.version,
        status=row.status,
        operations=_ops_to_domain(ops),
        snapshot_hash=row.snapshot_hash,
        created_by=row.created_by,
        created_at=row.created_at,
        expires_at=row.expires_at,
        submitted_at=row.submitted_at,
    )


def _cs_from_domain(cs: ChangeSet):
    row = ChangeSetRow(
        id=cs.id,
        document_id=cs.document_id,
        tenant_id=cs.tenant_id,
        target_module=cs.target_module,
        version=cs.version,
        status=cs.status,
        snapshot_hash=cs.snapshot_hash,
        created_by=cs.created_by,
        created_at=cs.created_at,
        expires_at=cs.expires_at,
        submitted_at=cs.submitted_at,
    )
    ops = [
        ProposedOperationRow(
            id=op.id,
            change_set_id=cs.id,
            target_module=op.target_module,
            target_entity=op.target_entity,
            operation_type=op.operation_type,
            target_id=op.target_id,
            before_json=op.before_json,
            after_json=op.after_json,
            evidence_refs=op.evidence_refs,
            validation_status=op.validation_status,
            risk_level=op.risk_level,
            status=op.status,
        )
        for op in cs.operations
    ]
    return row, ops


def _approval_to_domain(row: ApprovalRequestRow) -> ApprovalRequest:
    return ApprovalRequest(
        id=row.id,
        change_set_id=row.change_set_id,
        change_set_version=row.change_set_version,
        snapshot_hash=row.snapshot_hash,
        approver_id=row.approver_id,
        policy_version=row.policy_version,
        decision=row.decision,
        decided_at=row.decided_at,
        reason=row.reason,
        created_at=row.created_at,
    )


def _approval_from_domain(a: ApprovalRequest) -> ApprovalRequestRow:
    return ApprovalRequestRow(
        id=a.id,
        change_set_id=a.change_set_id,
        change_set_version=a.change_set_version,
        snapshot_hash=a.snapshot_hash,
        approver_id=a.approver_id,
        approver_role="admin",
        policy_version=a.policy_version,
        decision=a.decision,
        decided_at=a.decided_at,
        reason=a.reason,
        created_at=a.created_at,
    )


def _execrun_to_domain(row: ExecutionRunRow) -> ExecutionRun:
    return ExecutionRun(
        id=row.id,
        change_set_id=row.change_set_id,
        change_set_version=row.change_set_version,
        snapshot_hash=row.snapshot_hash,
        idempotency_key=row.idempotency_key,
        status=row.status,
        total_operations=row.total_operations,
        succeeded=row.succeeded,
        failed=row.failed,
        skipped=row.skipped,
        started_at=row.started_at,
        completed_at=row.completed_at,
        result_json=row.result_json or {},
    )


def _execrun_from_domain(r: ExecutionRun) -> ExecutionRunRow:
    return ExecutionRunRow(
        id=r.id,
        change_set_id=r.change_set_id,
        change_set_version=r.change_set_version,
        snapshot_hash=r.snapshot_hash,
        idempotency_key=r.idempotency_key,
        status=r.status,
        total_operations=r.total_operations,
        succeeded=r.succeeded,
        failed=r.failed,
        skipped=r.skipped,
        started_at=r.started_at,
        completed_at=r.completed_at,
        result_json=r.result_json or None,
    )


def _execop_to_domain(row: ExecutionOperationRow) -> ExecutionOperation:
    return ExecutionOperation(
        id=row.id,
        execution_run_id=row.execution_run_id,
        operation_id=row.operation_id,
        target_module=row.target_module,
        target_entity=row.target_entity,
        operation_type=row.operation_type,
        result=row.result,
        error_message=row.error_message,
        verified=row.verified,
        before_hash=row.before_hash,
        after_hash=row.after_hash,
        transaction_ref=row.transaction_ref,
    )


def _execop_from_domain(o: ExecutionOperation) -> ExecutionOperationRow:
    return ExecutionOperationRow(
        id=o.id,
        execution_run_id=o.execution_run_id,
        operation_id=o.operation_id,
        target_module=o.target_module,
        target_entity=o.target_entity,
        operation_type=o.operation_type,
        result=o.result,
        error_message=o.error_message,
        verified=o.verified,
        before_hash=o.before_hash,
        after_hash=o.after_hash,
        transaction_ref=o.transaction_ref,
    )


def _audit_to_domain(row: IntelligenceAuditEvent) -> AuditEvent:
    return AuditEvent(
        id=row.id,
        event_type=row.event_type,
        aggregate_type=row.aggregate_type,
        aggregate_id=row.aggregate_id,
        tenant_id=row.tenant_id,
        actor_id=row.actor_id,
        actor_type=row.actor_type,
        correlation_id=row.correlation_id,
        payload=row.payload or {},
        occurred_at=row.occurred_at,
    )


def _audit_from_domain(e: AuditEvent) -> IntelligenceAuditEvent:
    return IntelligenceAuditEvent(
        id=e.id,
        event_type=e.event_type,
        aggregate_type=e.aggregate_type,
        aggregate_id=e.aggregate_id,
        tenant_id=e.tenant_id,
        actor_id=e.actor_id,
        actor_type=e.actor_type,
        correlation_id=e.correlation_id,
        payload=e.payload or None,
        occurred_at=e.occurred_at,
    )


def _pevent_to_domain(row: ProcessingEventRow) -> ProcessingEvent:
    return ProcessingEvent(
        id=row.id,
        document_id=row.document_id,
        processing_run_id=row.processing_run_id,
        stage=row.stage,
        status=row.status,
        message=row.message,
        detail=row.detail or {},
        occurred_at=row.occurred_at,
    )


def _pevent_from_domain(e: ProcessingEvent) -> ProcessingEventRow:
    return ProcessingEventRow(
        id=e.id,
        document_id=e.document_id,
        processing_run_id=e.processing_run_id,
        stage=e.stage,
        status=e.status,
        message=e.message,
        detail=e.detail or None,
        occurred_at=e.occurred_at,
    )


def _evidence_to_domain(row: DocumentEvidenceRow) -> EvidenceRecord:
    return EvidenceRecord(
        id=row.id,
        document_id=row.document_id,
        processing_run_id=row.processing_run_id,
        page=row.page,
        table=row.table_index,
        row=row.row,
        col=row.col,
        sheet=row.sheet,
        cell=row.cell,
        original_text=row.original_text,
        normalized_value=row.normalized_value,
        extraction_method=row.extraction_method,
        confidence=row.confidence,
        field_path=row.field_path,
        module=row.module,
        entity=row.entity,
        field_name=row.field_name or "",
        source_ref=row.source_ref or "",
        change_set_id=row.change_set_id,
        operation_id=row.operation_id,
        finding_ids=row.finding_ids or [],
    )


def _evidence_from_domain(r: EvidenceRecord) -> DocumentEvidenceRow:
    return DocumentEvidenceRow(
        id=r.id,
        document_id=r.document_id,
        processing_run_id=r.processing_run_id,
        page=r.page,
        table_index=r.table,
        row=r.row,
        col=r.col,
        sheet=r.sheet,
        cell=r.cell,
        original_text=r.original_text,
        normalized_value=r.normalized_value,
        extraction_method=r.extraction_method,
        confidence=r.confidence,
        field_path=r.field_path,
        module=r.module,
        entity=r.entity,
        field_name=r.field_name or "",
        source_ref=r.source_ref or "",
        change_set_id=r.change_set_id,
        operation_id=r.operation_id,
        finding_ids=r.finding_ids or [],
    )


def _provider_to_domain(row: LLMProviderConfigRow) -> LLMProviderConfig:
    return LLMProviderConfig(
        provider_id=row.provider_id,
        name=row.name,
        endpoint_url=row.endpoint_url,
        api_key_ref=row.api_key_ref,
        default_model=row.default_model,
        status=row.status,
        max_tokens=row.max_tokens,
        timeout_seconds=row.timeout_seconds,
        concurrency=row.concurrency,
        content_size_limit=row.content_size_limit,
        max_pages_for_llm=row.max_pages_for_llm,
    )


def _provider_from_domain(p: LLMProviderConfig) -> LLMProviderConfigRow:
    return LLMProviderConfigRow(
        provider_id=p.provider_id,
        name=p.name,
        endpoint_url=p.endpoint_url,
        api_key_ref=p.api_key_ref,
        default_model=p.default_model,
        status=p.status,
        max_tokens=p.max_tokens,
        timeout_seconds=p.timeout_seconds,
        concurrency=p.concurrency,
        content_size_limit=p.content_size_limit,
        max_pages_for_llm=p.max_pages_for_llm,
    )


def _module_from_row(row: ModuleSchemaRegistryRow,
                     registry: "SQLModuleRegistryStore") -> ModuleRegistration:
    entities = []
    for ent_row in registry._entity_rows(row.module):
        entities.append(ent_row)
    return ModuleRegistration(
        module=row.module,
        version=row.version,
        description=row.description,
        entities=entities,
    )


class _SQLStoreBase:
    """Common session plumbing for the SQL-backed stores."""

    def __init__(self, engine: Engine) -> None:
        self.engine = engine
        self._sessions = _session_factory(engine)

    def _session(self) -> Session:
        return _session_for(self.engine)


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------
class SQLDocumentsStore(_SQLStoreBase):
    """SQL-backed documents store.

    Implements the public interface of :class:`DocumentsStore` against
    the database. The in-memory store is *not* inherited: SQL is the
    source of truth, and duplicate detection is done in the DB, not in
    a per-process dict.
    """

    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def add(self, doc: SourceDocument) -> None:
        with self._session() as s, s.begin():
            if s.get(Document, doc.id) is not None:
                raise StoreError(f"duplicate document id: {doc.id}")
            existing = s.execute(
                select(Document.id).where(Document.sha256 == doc.sha256)
            ).scalar_one_or_none()
            if existing is not None:
                raise StoreError(f"duplicate sha256: {doc.sha256}")
            s.add(_doc_from_domain(doc))

    def get(self, doc_id: str) -> Optional[SourceDocument]:
        with self._session() as s:
            row = s.get(Document, doc_id)
            return _doc_to_domain(row) if row else None

    def find_by_sha256(self, sha: str) -> Optional[SourceDocument]:
        with self._session() as s:
            row = s.execute(
                select(Document).where(Document.sha256 == sha)
            ).scalar_one_or_none()
            return _doc_to_domain(row) if row else None

    def list_by_tenant(self, tenant_id: str) -> List[SourceDocument]:
        with self._session() as s:
            rows = s.execute(
                select(Document)
                .where(Document.tenant_id == tenant_id)
                .order_by(Document.created_at)
            ).scalars().all()
            return [_doc_to_domain(r) for r in rows]

    def find_in_tenant(self, tenant_id: str, sha256: str) -> Optional[SourceDocument]:
        with self._session() as s:
            row = s.execute(
                select(Document)
                .where(Document.tenant_id == tenant_id, Document.sha256 == sha256)
            ).scalar_one_or_none()
            return _doc_to_domain(row) if row else None

    def update_status(self, doc_id: str, status: str) -> None:
        with self._session() as s, s.begin():
            row = s.get(Document, doc_id)
            if row is None:
                raise StoreError(f"document not found: {doc_id}")
            row.status = status

    def count(self) -> int:
        with self._session() as s:
            return s.execute(select(func.count()).select_from(Document)).scalar_one()


# ---------------------------------------------------------------------------
# Processing runs
# ---------------------------------------------------------------------------
class SQLProcessingRunsStore(_SQLStoreBase):
    def __init__(self, engine: Engine) -> None:
        self._engine_ref = engine
        _SQLStoreBase.__init__(self, engine)

    def add(self, run: ProcessingRun) -> None:
        with self._session() as s, s.begin():
            s.add(_run_from_domain(run))

    def get(self, run_id: str) -> Optional[ProcessingRun]:
        with self._session() as s:
            row = s.get(ProcessingRunRow, run_id)
            return _run_to_domain(row) if row else None

    def list_by_document(self, document_id: str) -> List[ProcessingRun]:
        with self._session() as s:
            rows = s.execute(
                select(ProcessingRunRow)
                .where(ProcessingRunRow.document_id == document_id)
                .order_by(ProcessingRunRow.run_number)
            ).scalars().all()
            return [_run_to_domain(r) for r in rows]

    def list_by_tenant(self, tenant_id: str) -> List[ProcessingRun]:
        with self._session() as s:
            rows = s.execute(
                select(ProcessingRunRow)
                .where(ProcessingRunRow.tenant_id == tenant_id)
                .order_by(ProcessingRunRow.started_at, ProcessingRunRow.run_number)
            ).scalars().all()
            return [_run_to_domain(r) for r in rows]

    def next_run_number(self, document_id: str) -> int:
        with self._session() as s:
            n = s.execute(
                select(func.max(ProcessingRunRow.run_number))
                .where(ProcessingRunRow.document_id == document_id)
            ).scalar_one()
            return (n or 0) + 1

    def update_stage(self, run_id: str, stage: str, status: str,
                     detail: Optional[Dict[str, Any]] = None) -> None:
        from datetime import datetime, timezone
        with self._session() as s, s.begin():
            row = s.get(ProcessingRunRow, run_id)
            if row is None:
                raise StoreError(f"run not found: {run_id}")
            stages = dict(row.stages or {})
            stages[stage] = {"status": status, **(detail or {})}
            row.stages = stages

    def complete(self, run_id: str, status: str,
                 error_code: Optional[str] = None) -> None:
        from datetime import datetime, timezone
        with self._session() as s, s.begin():
            row = s.get(ProcessingRunRow, run_id)
            if row is None:
                raise StoreError(f"run not found: {run_id}")
            row.status = status
            row.error_code = error_code
            row.completed_at = datetime.now(timezone.utc).isoformat()

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(ProcessingRunRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Extraction artifacts
# ---------------------------------------------------------------------------
class SQLExtractionArtifactsStore(_SQLStoreBase):
    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def add(self, artifact: ExtractionArtifact) -> None:
        with self._session() as s, s.begin():
            s.add(_artifact_from_domain(artifact))

    def list_by_run(self, run_id: str) -> List[ExtractionArtifact]:
        with self._session() as s:
            rows = s.execute(
                select(ExtractionArtifactRow)
                .where(ExtractionArtifactRow.processing_run_id == run_id)
                .order_by(ExtractionArtifactRow.page_number)
            ).scalars().all()
            return [_artifact_to_domain(r) for r in rows]

    def get(self, artifact_id: str) -> Optional[ExtractionArtifact]:
        with self._session() as s:
            row = s.get(ExtractionArtifactRow, artifact_id)
            return _artifact_to_domain(row) if row else None

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(ExtractionArtifactRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Intelligence results
# ---------------------------------------------------------------------------
class SQLIntelligenceResultsStore(_SQLStoreBase):
    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def add(self, result: IntelligenceResult) -> None:
        with self._session() as s, s.begin():
            s.add(_intel_from_domain(result))

    def list_by_run(self, run_id: str) -> List[IntelligenceResult]:
        with self._session() as s:
            rows = s.execute(
                select(IntelligenceResultRow)
                .where(IntelligenceResultRow.processing_run_id == run_id)
            ).scalars().all()
            return [_intel_to_domain(r) for r in rows]

    def get(self, result_id: str) -> Optional[IntelligenceResult]:
        with self._session() as s:
            row = s.get(IntelligenceResultRow, result_id)
            return _intel_to_domain(row) if row else None

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(IntelligenceResultRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Validation findings
# ---------------------------------------------------------------------------
class SQLValidationFindingsStore(_SQLStoreBase):
    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def add(self, finding: ValidationFinding) -> None:
        with self._session() as s, s.begin():
            s.add(_finding_from_domain(finding))

    def list_by_run(self, run_id: str) -> List[ValidationFinding]:
        with self._session() as s:
            rows = s.execute(
                select(ValidationFindingRow)
                .where(ValidationFindingRow.processing_run_id == run_id)
            ).scalars().all()
            return [_finding_to_domain(r) for r in rows]

    def list_by_document(self, document_id: str) -> List[ValidationFinding]:
        with self._session() as s:
            rows = s.execute(
                select(ValidationFindingRow)
                .where(ValidationFindingRow.document_id == document_id)
            ).scalars().all()
            return [_finding_to_domain(r) for r in rows]

    def has_blocking(self, run_id: str) -> bool:
        with self._session() as s:
            found = s.execute(
                select(func.count())
                .select_from(ValidationFindingRow)
                .where(
                    ValidationFindingRow.processing_run_id == run_id,
                    ValidationFindingRow.severity.in_(["critical", "error"]),
                    ValidationFindingRow.resolved == False,  # noqa: E712
                )
            ).scalar_one()
            return found > 0

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(ValidationFindingRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Change sets (+ proposed operations)
# ---------------------------------------------------------------------------
class SQLChangeSetsStore(_SQLStoreBase):
    """SQL-backed change set store.

    Note: unlike the in-memory store, rows are immutable after insert.
    Status changes are persisted via ``mark_executed``; the engines that
    mutate the in-memory objects in place (e.g. ``ChangeSetEngine.submit``)
    will not propagate to SQL unless re-fetched — this store is intended
    for the orchestrator's persistence path, where the engines operate on
    in-memory objects and this store mirrors their results.
    """

    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def _load(self, s: Session, cs_id: str) -> Optional[ChangeSet]:
        row = s.get(ChangeSetRow, cs_id)
        if row is None:
            return None
        ops = s.execute(
            select(ProposedOperationRow)
            .where(ProposedOperationRow.change_set_id == cs_id)
        ).scalars().all()
        return _cs_to_domain(row, ops)

    def add(self, cs: ChangeSet) -> None:
        with self._session() as s, s.begin():
            row, ops = _cs_from_domain(cs)
            s.add(row)
            s.flush()
            for op in ops:
                s.add(op)

    def get(self, cs_id: str) -> Optional[ChangeSet]:
        with self._session() as s:
            return self._load(s, cs_id)

    def save(self, cs: ChangeSet) -> None:
        """Upsert the change set and all of its operations.

        Mirrors the in-memory store's behaviour where the engine mutates the
        ChangeSet object in place; callers use this to persist the
        mutated state back to SQL.
        """
        with self._session() as s, s.begin():
            row, ops = _cs_from_domain(cs)
            s.merge(row)
            s.flush()
            for op in ops:
                s.merge(op)

    def latest_for_document(self, document_id: str) -> Optional[ChangeSet]:
        with self._session() as s:
            rows = s.execute(
                select(ChangeSetRow)
                .where(ChangeSetRow.document_id == document_id)
                .order_by(ChangeSetRow.version.desc())
                .limit(1)
            ).scalars().all()
            if not rows:
                return None
            return self._load(s, rows[0].id)

    def list_by_tenant(self, tenant_id: str,
                       status: Optional[str] = None) -> List[ChangeSet]:
        with self._session() as s:
            q = (
                select(ChangeSetRow)
                .where(ChangeSetRow.tenant_id == tenant_id)
                .order_by(ChangeSetRow.created_at)
            )
            if status:
                q = q.where(ChangeSetRow.status == status)
            rows = s.execute(q).scalars().all()
            return [self._load(s, r.id) for r in rows]

    def get_operation(self, op_id: str) -> Optional[ChangeSet]:
        """Find the change set containing the given operation id."""
        with self._session() as s:
            row = s.execute(
                select(ProposedOperationRow)
                .where(ProposedOperationRow.id == op_id)
            ).scalar_one_or_none()
            if row is None:
                return None
            return self._load(s, row.change_set_id)

    def mark_executed(self, cs_id: str, partial: bool = False) -> None:
        with self._session() as s, s.begin():
            row = s.get(ChangeSetRow, cs_id)
            if row is None:
                raise StoreError(f"change set not found: {cs_id}")
            row.status = "partially_executed" if partial else "executed"

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(ChangeSetRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------
class SQLApprovalsStore(_SQLStoreBase):
    def __init__(self, engine: Engine,
                 change_sets: Optional[SQLChangeSetsStore] = None) -> None:
        _SQLStoreBase.__init__(self, engine)
        self._change_sets = change_sets

    def add(self, approval: ApprovalRequest) -> None:
        with self._session() as s, s.begin():
            s.add(_approval_from_domain(approval))

    def get(self, approval_id: str) -> Optional[ApprovalRequest]:
        with self._session() as s:
            row = s.get(ApprovalRequestRow, approval_id)
            return _approval_to_domain(row) if row else None

    def list_for_change_set(self, cs_id: str) -> List[ApprovalRequest]:
        with self._session() as s:
            rows = s.execute(
                select(ApprovalRequestRow)
                .where(ApprovalRequestRow.change_set_id == cs_id)
            ).scalars().all()
            return [_approval_to_domain(r) for r in rows]

    def list_pending(self, tenant_id: str) -> List[ApprovalRequest]:
        results: List[ApprovalRequest] = []
        with self._session() as s:
            for row in s.execute(
                select(ApprovalRequestRow).where(
                    ApprovalRequestRow.decision == "pending")
            ).scalars().all():
                if self._change_sets is not None:
                    cs = self._change_sets.get(row.change_set_id)
                    if cs is None or cs.tenant_id != tenant_id:
                        continue
                ap = _approval_to_domain(row)
                results.append(ap)
        return results

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(ApprovalRequestRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Executions
# ---------------------------------------------------------------------------
class SQLExecutionsStore(_SQLStoreBase):
    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def add_run(self, run: ExecutionRun) -> None:
        with self._session() as s, s.begin():
            s.add(_execrun_from_domain(run))

    def get_run(self, exec_id: str) -> Optional[ExecutionRun]:
        with self._session() as s:
            row = s.get(ExecutionRunRow, exec_id)
            return _execrun_to_domain(row) if row else None

    def find_by_idempotency(self, key: str) -> Optional[ExecutionRun]:
        with self._session() as s:
            row = s.execute(
                select(ExecutionRunRow)
                .where(ExecutionRunRow.idempotency_key == key)
            ).scalar_one_or_none()
            return _execrun_to_domain(row) if row else None

    def add_operation(self, op: ExecutionOperation) -> None:
        with self._session() as s, s.begin():
            s.add(_execop_from_domain(op))

    def list_operations(self, exec_id: str) -> List[ExecutionOperation]:
        with self._session() as s:
            rows = s.execute(
                select(ExecutionOperationRow)
                .where(ExecutionOperationRow.execution_run_id == exec_id)
            ).scalars().all()
            return [_execop_to_domain(r) for r in rows]

    def list_by_change_set(self, cs_id: str) -> List[ExecutionRun]:
        with self._session() as s:
            rows = s.execute(
                select(ExecutionRunRow)
                .where(ExecutionRunRow.change_set_id == cs_id)
            ).scalars().all()
            return [_execrun_to_domain(r) for r in rows]

    def count_runs(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(ExecutionRunRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Audit events
# ---------------------------------------------------------------------------
class SQLAuditEventsStore(_SQLStoreBase):
    def __init__(self, engine: Engine, max_events: int = 10_000) -> None:
        self._max = max_events
        _SQLStoreBase.__init__(self, engine)

    def emit(self, event: AuditEvent) -> None:
        with self._session() as s, s.begin():
            s.add(_audit_from_domain(event))
            # Keep the table bounded like the in-memory store
            count = s.execute(
                select(func.count()).select_from(IntelligenceAuditEvent)
            ).scalar_one()
            if count > self._max:
                oldest = s.execute(
                    select(IntelligenceAuditEvent)
                    .order_by(IntelligenceAuditEvent.occurred_at)
                    .limit(count - self._max)
                ).scalars().all()
                for row in oldest:
                    s.delete(row)

    def list_by_tenant(self, tenant_id: str,
                       limit: int = 100) -> List[AuditEvent]:
        with self._session() as s:
            rows = s.execute(
                select(IntelligenceAuditEvent)
                .where(IntelligenceAuditEvent.tenant_id == tenant_id)
                .order_by(IntelligenceAuditEvent.occurred_at.desc())
                .limit(limit)
            ).scalars().all()
            return [
                _audit_to_domain(r) for r in
                sorted(rows, key=lambda r: r.occurred_at)
            ]

    def list_by_aggregate(self, aggregate_type: str,
                          aggregate_id: str) -> List[AuditEvent]:
        with self._session() as s:
            rows = s.execute(
                select(IntelligenceAuditEvent)
                .where(
                    IntelligenceAuditEvent.aggregate_type == aggregate_type,
                    IntelligenceAuditEvent.aggregate_id == aggregate_id,
                )
                .order_by(IntelligenceAuditEvent.occurred_at)
            ).scalars().all()
            return [_audit_to_domain(r) for r in rows]

    def last_event(self) -> Optional[AuditEvent]:
        with self._session() as s:
            row = s.execute(
                select(IntelligenceAuditEvent)
                .order_by(IntelligenceAuditEvent.occurred_at.desc())
                .limit(1)
            ).scalars().first()
            return _audit_to_domain(row) if row else None

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(IntelligenceAuditEvent)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Processing events
# ---------------------------------------------------------------------------
class SQLProcessingEventsStore(_SQLStoreBase):
    def __init__(self, engine: Engine, max_events: int = 5000) -> None:
        self._max = max_events
        _SQLStoreBase.__init__(self, engine)

    def emit(self, event: ProcessingEvent) -> None:
        with self._session() as s, s.begin():
            s.add(_pevent_from_domain(event))

    def list_by_document(self, document_id: str,
                         limit: int = 100) -> List[ProcessingEvent]:
        with self._session() as s:
            rows = s.execute(
                select(ProcessingEventRow)
                .where(ProcessingEventRow.document_id == document_id)
                .order_by(ProcessingEventRow.occurred_at.desc())
                .limit(limit)
            ).scalars().all()
            return [_pevent_to_domain(r) for r in
                    sorted(rows, key=lambda r: r.occurred_at)]

    def list_by_run(self, run_id: str, limit: int = 100) -> List[ProcessingEvent]:
        with self._session() as s:
            rows = s.execute(
                select(ProcessingEventRow)
                .where(ProcessingEventRow.processing_run_id == run_id)
                .order_by(ProcessingEventRow.occurred_at.desc())
                .limit(limit)
            ).scalars().all()
            return [_pevent_to_domain(r) for r in
                    sorted(rows, key=lambda r: r.occurred_at)]

    def last_event(self) -> Optional[ProcessingEvent]:
        with self._session() as s:
            row = s.execute(
                select(ProcessingEventRow)
                .order_by(ProcessingEventRow.occurred_at.desc())
                .limit(1)
            ).scalars().first()
            return _pevent_to_domain(row) if row else None

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(ProcessingEventRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Evidence
# ---------------------------------------------------------------------------
class SQLEvidenceStore(_SQLStoreBase):
    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def add(self, record: EvidenceRecord) -> None:
        with self._session() as s, s.begin():
            s.merge(_evidence_from_domain(record))

    def list_by_document(self, document_id: str) -> List[EvidenceRecord]:
        with self._session() as s:
            rows = s.execute(
                select(DocumentEvidenceRow)
                .where(DocumentEvidenceRow.document_id == document_id)
            ).scalars().all()
            return [_evidence_to_domain(r) for r in rows]

    def list_by_run(self, run_id: str) -> List[EvidenceRecord]:
        with self._session() as s:
            rows = s.execute(
                select(DocumentEvidenceRow)
                .where(DocumentEvidenceRow.processing_run_id == run_id)
            ).scalars().all()
            return [_evidence_to_domain(r) for r in rows]

    def list_by_change_set(self, change_set_id: str) -> List[EvidenceRecord]:
        with self._session() as s:
            rows = s.execute(
                select(DocumentEvidenceRow)
                .where(DocumentEvidenceRow.change_set_id == change_set_id)
            ).scalars().all()
            return [_evidence_to_domain(r) for r in rows]

    def get(self, evidence_id: str) -> Optional[EvidenceRecord]:
        with self._session() as s:
            row = s.get(DocumentEvidenceRow, evidence_id)
            return _evidence_to_domain(row) if row else None

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(DocumentEvidenceRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# LLM providers
# ---------------------------------------------------------------------------
class SQLProvidersStore(_SQLStoreBase):
    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def add(self, provider: LLMProviderConfig) -> None:
        with self._session() as s, s.begin():
            existing = s.get(LLMProviderConfigRow, provider.provider_id)
            if existing is not None:
                s.delete(existing)
            s.add(_provider_from_domain(provider))

    def get(self, provider_id: str) -> Optional[LLMProviderConfig]:
        with self._session() as s:
            row = s.get(LLMProviderConfigRow, provider_id)
            return _provider_to_domain(row) if row else None

    def list(self) -> List[LLMProviderConfig]:
        with self._session() as s:
            rows = s.execute(select(LLMProviderConfigRow)).scalars().all()
            return [_provider_to_domain(r) for r in rows]

    def set_status(self, provider_id: str, status: str) -> None:
        with self._session() as s, s.begin():
            row = s.get(LLMProviderConfigRow, provider_id)
            if row is not None:
                row.status = status

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(LLMProviderConfigRow)
            ).scalar_one()


# ---------------------------------------------------------------------------
# Module registry
# ---------------------------------------------------------------------------
class SQLModuleRegistryStore(_SQLStoreBase):
    """SQL-backed module schema registry.

    Modules and their entities are stored in ``module_schema_registry``
    plus the field/validation rows from the seed data. Because
    ``ModuleRegistration`` is a dataclass consumed by the validation
    engine, this store reconstitutes it from the rows on each read.
    """

    def __init__(self, engine: Engine) -> None:
        _SQLStoreBase.__init__(self, engine)

    def register(self, module: ModuleRegistration) -> None:
        from .contracts import ModuleEntitySchema
        with self._session() as s, s.begin():
            existing = s.get(ModuleSchemaRegistryRow, module.module)
            if existing is not None:
                s.delete(existing)
            s.add(ModuleSchemaRegistryRow(
                module=module.module,
                version=module.version,
                description=module.description,
            ))
            s.flush()
            for ent in module.entities:
                for fname, ftype in (ent.field_types or {}).items():
                    s.add(_FieldRow(
                        module=module.module,
                        entity=ent.entity,
                        field_name=fname,
                        field_type=ftype,
                        required=fname in (ent.required_fields or []),
                        enum_values=(ent.enum_values or {}).get(fname),
                    ))
                for rule in (ent.validation_rules or []):
                    s.add(_RuleRow(
                        module=module.module,
                        entity=ent.entity,
                        rule=str(rule.get("rule", "")),
                        field=str(rule.get("field", "")),
                        description=str(rule.get("description", "")),
                        rule_json=rule,
                    ))

    def _entity_rows(self, module_id: str) -> List[Any]:
        from .contracts import ModuleEntitySchema
        with self._session() as s:
            fields = s.execute(
                select(ModuleFieldRegistryRow)
                .where(ModuleFieldRegistryRow.module == module_id)
            ).scalars().all()
            by_entity: Dict[str, List[Any]] = {}
            for f in fields:
                by_entity.setdefault(f.entity, []).append(f)
            entities: List[ModuleEntitySchema] = []
            for entity_name, rows in by_entity.items():
                field_types = {r.field_name: r.field_type for r in rows}
                required = [r.field_name for r in rows if r.required]
                optional = [r.field_name for r in rows if not r.required]
                entities.append(ModuleEntitySchema(
                    module=module_id,
                    entity=entity_name,
                    description="",
                    schema_version=1,
                    operations=["create", "update"],
                    required_fields=required,
                    optional_fields=optional,
                    field_types=field_types,
                ))
            return entities
        

    def get(self, module_id: str) -> Optional[ModuleRegistration]:
        with self._session() as s:
            row = s.get(ModuleSchemaRegistryRow, module_id)
            if row is None:
                return None
            return _module_from_row(row, self)

    def list(self) -> List[ModuleRegistration]:
        with self._session() as s:
            rows = s.execute(select(ModuleSchemaRegistryRow)).scalars().all()
            return [_module_from_row(r, self) for r in rows]

    def find_entity(self, module_id: str, entity: str) -> Any:
        mod = self.get(module_id)
        if mod is None:
            return None
        for ent in mod.entities:
            if ent.entity == entity:
                return ent
        return None

    def count(self) -> int:
        with self._session() as s:
            return s.execute(
                select(func.count()).select_from(ModuleSchemaRegistryRow)
            ).scalar_one()


def _FieldRow(**kw: Any) -> Any:
    return ModuleFieldRegistryRow(**kw)


def _RuleRow(**kw: Any) -> Any:
    from .pg_models import ModuleValidationRulesRow
    return ModuleValidationRulesRow(**kw)


# ---------------------------------------------------------------------------
# Composite SQL store set
# ---------------------------------------------------------------------------
class SQLStores:
    """All SQL-backed stores in one object, shaped like
    ``DocumentIntelligenceStores`` so the orchestrator can be built
    with it via the same wiring (the engines accept the stores via
    composition; engines only use the public methods that are
    overridden here).

    Create with an explicit engine (tests use SQLite in-memory)::

        engine = create_engine("sqlite:///:memory:",
                               connect_args={"check_same_thread": False},
                               poolclass=StaticPool)
        ensure_core_schema(engine)
        Base.metadata.create_all(engine)
        stores = SQLStores(engine)

    Or from the environment connection string::

        stores = SQLStores.from_env()
    """

    def __init__(self, engine: Engine) -> None:
        self.engine = engine
        self.documents: SQLDocumentsStore = SQLDocumentsStore(engine)
        self.runs: SQLProcessingRunsStore = SQLProcessingRunsStore(engine)
        self.extraction: SQLExtractionArtifactsStore = \
            SQLExtractionArtifactsStore(engine)
        self.intelligence: SQLIntelligenceResultsStore = \
            SQLIntelligenceResultsStore(engine)
        self.validation: SQLValidationFindingsStore = \
            SQLValidationFindingsStore(engine)
        self.change_sets: SQLChangeSetsStore = SQLChangeSetsStore(engine)
        self.approvals: SQLApprovalsStore = SQLApprovalsStore(
            engine, change_sets=self.change_sets)
        self.executions: SQLExecutionsStore = SQLExecutionsStore(engine)
        self.audit: SQLAuditEventsStore = SQLAuditEventsStore(engine)
        self.processing_events: SQLProcessingEventsStore = \
            SQLProcessingEventsStore(engine)
        self.evidence: SQLEvidenceStore = SQLEvidenceStore(engine)
        self.providers: SQLProvidersStore = SQLProvidersStore(engine)
        self.module_registry: SQLModuleRegistryStore = \
            SQLModuleRegistryStore(engine)
        # The orchestrator also touches these stores; they live in
        # stores.py and are kept in-memory (metrics are observations,
        # audit_log is the hash-chained tamper-evident ledger). They
        # are not SQL-backed in this engine version.
        from .stores import AuditLogStore, MetricsStore
        self.audit_log: AuditLogStore = AuditLogStore()
        self.metrics: MetricsStore = MetricsStore()

    @classmethod
    def from_env(cls) -> "SQLStores":
        engine = create_engine(
            database_url(), pool_pre_ping=True, future=True)
        return cls(engine)


def init_engine(url: Optional[str] = None, *, test_schema: bool = False
                ) -> Engine:
    """Create an engine and build the schema.

    ``test_schema`` also creates the stub core tables (tenants/users/roles)
    for SQLite; harmless on Postgres if they already exist (CREATE
    guarded by IF NOT EXISTS in the migration, but stub creation here
    only runs for SQLite dialects).
    """
    url = url or database_url()
    engine = create_engine(url, pool_pre_ping=True, future=True)
    if test_schema or engine.dialect.name == "sqlite":
        ensure_core_schema(engine)
    Base.metadata.create_all(engine)
    return engine
