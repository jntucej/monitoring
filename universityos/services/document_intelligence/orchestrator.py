"""Document Intelligence Orchestrator — the pipeline coordinator.

This is the single entry point that the API layer uses. It wires
together all engines and stores and provides the high-level
operations that correspond to the user journey stages:

  Stage A: upload_document
  Stage B: process_document (async pipeline)
  Stage C: create_change_set, preview, edit, revalidate, submit
  Stage D: request_approval, approve, reject
  Stage E: execute_execution, reconcile, compensate
"""
from __future__ import annotations

import hashlib
import os
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from .contracts import (
    ApprovalDecision,
    ApprovalRequest,
    AuditEvent,
    AuditLogCategory,
    ChangeSet,
    ChangeSetStatus,
    DocumentStatus,
    EvidenceRecord,
    ExecutionRun,
    LLMProviderConfig,
    MetricPoint,
    ModuleEntitySchema,
    ModuleRegistration,
    ProcessingEvent,
    ProcessingRun,
    ProposedOperation,
    SecurityEventType,
    SourceDocument,
    ValidationFinding,
    new_change_set_id,
    new_document_id,
    new_run_id,
    new_evidence_id,
)
from .extraction import (
    BlockedExtraction,
    ExtractionResult,
    extract_document,
)
from .llm import LLMGateway, LLMUnavailableError, LLMProvider
from .security import (
    ClamAVScanner,
    FiletypeVerifier,
    NoOpScanner,
    ScanResult,
    ScannerUnavailable,
)
from .stores import DocumentIntelligenceStores
from .validation import ValidationEngine
from .change_sets import ChangeSetEngine, ChangeSetError
from .approval import ApprovalEngine, ApprovalError, ApprovalPolicy
from .execution import (
    ExecutionEngine,
    ExecutionError,
    ModuleRecordStore,
)
from .jobs import Job, JobQueue, InMemoryJobStore
from .module_adapters import ModuleWriteAdapterRegistry, InMemoryModuleAdapter
from .evidence_linker import EvidenceLinker

PIPELINE_VERSION = "1.0"


def new_audit_id() -> str:
    return f"AUD-{uuid.uuid4().hex[:12]}"


class DocumentIntelligenceError(Exception):
    def __init__(self, code: str, message: str,
                 retryable: bool = False) -> None:
        self.code = code
        self.retryable = retryable
        super().__init__(f"{code}: {message}")


# ---------------------------------------------------------------------------
# Orchestrator
# ---------------------------------------------------------------------------
class DocumentIntelligenceOrchestrator:
    """Wires all engines, stores, and the LLM gateway into one object.

    The API layer holds one instance (or accesses it via the shared
    state object in web_app.py)."""

    def __init__(
        self,
        stores: Optional[DocumentIntelligenceStores] = None,
        llm: Optional[LLMGateway] = None,
        module_records: Optional[ModuleRecordStore] = None,
        scanner: Optional[Any] = None,
        job_queue: Optional[JobQueue] = None,
    ) -> None:
        self.stores = stores or DocumentIntelligenceStores()
        self.stores.seed_default_modules()

        self.validation = ValidationEngine(self.stores.module_registry)
        self.change_sets = ChangeSetEngine(
            self.stores.change_sets, self.validation,
            composite=self.stores,
        )
        self.approvals = ApprovalEngine(
            self.stores.approvals, self.stores.change_sets
        )
        self.execution = ExecutionEngine(
            self.stores.executions,
            self.stores.change_sets,
            self.approvals,
            module_records or ModuleRecordStore(),
        )
        self.module_records: ModuleRecordStore = (
            module_records if module_records is not None
            else self.execution._registry  # type: ignore
        )
        self.llm = llm or LLMGateway()
        self.scanner = scanner or NoOpScanner()
        self.filetype_verifier = FiletypeVerifier()
        self.evidence_linker = EvidenceLinker(self.stores.evidence)

        # Durable job queue; in-memory by default, PostgresJobStore in prod.
        self.job_queue: JobQueue = job_queue or JobQueue(InMemoryJobStore())

        # Seed default approval policies for registered modules
        self._seed_policies()

    # -- policy seeding --------------------------------------------------------
    def _seed_policies(self) -> None:
        for policy_id in (
            "academic_event_policy",
            "tpo_placement_policy",
            "faculty_profile_policy",
            "student_profile_policy",
            "exam_schedule_policy",
        ):
            self.approvals.register_policy(ApprovalPolicy(
                policy_id=policy_id,
                version=1,
                auto_approve_low_risk=False,
                single_approver_medium=True,
                multi_approver_high=2,
                expiry_hours=72,
                min_approver_role="admin",
            ))

    # -- audit helpers -----------------------------------------------------------
    def _audit(
        self,
        event_type: str,
        aggregate_type: str,
        aggregate_id: str,
        tenant_id: str,
        actor_id: str,
        actor_type: str,
        correlation_id: str,
        payload: Dict[str, Any],
    ) -> None:
        event = AuditEvent(
            id=new_audit_id(),
            event_type=event_type,
            aggregate_type=aggregate_type,
            aggregate_id=aggregate_id,
            tenant_id=tenant_id,
            actor_id=actor_id,
            actor_type=actor_type,
            correlation_id=correlation_id,
            payload=payload,
            occurred_at=datetime.now(timezone.utc).isoformat(),
        )
        self.stores.audit.emit(event)

        # Section 17: tamper-protected hash-chained audit record.
        # Category derived from the event_type prefix so the audit log is
        # searchable by category without storing it redundantly.
        prefix = event_type.split(".", 1)[0]
        category_map = {
            "upload": "application",
            "uploads": "application",
            "ocr": "document_processing",
            "processing": "document_processing",
            "security": "security",
            "approval": "approval",
            "execution": "execution",
            "reconciliation": "execution",
            "llm": "llm_usage",
            "provider": "llm_usage",
        }
        category = category_map.get(prefix, "application")
        self.stores.audit_log.emit(
            category=category,
            event_type=event_type,
            tenant_id=tenant_id,
            actor_id=actor_id,
            document_id=payload.get("document_id"),
            run_id=payload.get("run_id"),
            change_set_id=payload.get("change_set_id"),
            execution_id=payload.get("execution_id"),
            correlation_id=correlation_id,
            payload=payload,
        )

    def _processing_event(
        self,
        doc_id: str,
        run_id: str,
        stage: str,
        status: str,
        message: str,
        detail: Optional[Dict[str, Any]] = None,
    ) -> None:
        event = ProcessingEvent(
            id=new_audit_id(),
            document_id=doc_id,
            processing_run_id=run_id,
            stage=stage,
            status=status,
            message=message,
            detail=detail or {},
            occurred_at=datetime.now(timezone.utc).isoformat(),
        )
        self.stores.processing_events.emit(event)

    # =========================================================================
    # Stage A — Upload
    # =========================================================================
    def upload_document(
        self,
        tenant_id: str,
        user_id: str,
        filename: str,
        data: bytes,
        mime_type: str,
        context: Optional[Dict[str, Any]] = None,
        retention_days: int = 365,
    ) -> Dict[str, Any]:
        """Accept a document upload. Returns the document id and initial
        status. The document is quarantined; no module data is touched."""
        sha256 = hashlib.sha256(data).hexdigest()

        # Duplicate detection (same content in same tenant)
        existing = self.stores.documents.find_in_tenant(tenant_id, sha256)
        if existing is not None:
            return {
                "duplicate": True,
                "document": existing.to_dict(),
                "note": (
                    "Identical document already uploaded in this tenant. "
                    "Use the existing document ID or reprocess it."
                ),
            }

        doc_id = new_document_id()
        storage_key = f"{tenant_id}/{doc_id}.bin"
        now = datetime.now(timezone.utc)
        expires_at = (now + timedelta(days=retention_days)).isoformat()

        doc = SourceDocument(
            id=doc_id,
            tenant_id=tenant_id,
            uploaded_by=user_id,
            filename=filename,
            mime_type=mime_type,
            size_bytes=len(data),
            sha256=sha256,
            storage_key=storage_key,
            status=DocumentStatus.QUARANTINED.value,
            context=context or {},
            created_at=now.isoformat(),
            retention_days=retention_days,
            expires_at=expires_at,
        )
        # Store raw bytes for the extraction pipeline (the same key the
        # HTTP router passes via context). Kept here too so direct
        # orchestrator calls work without S3/object storage.
        # Raw bytes live in in-memory context only; the persisted JSON
        # context is safe to serialize to Postgres.
        mem_file_data = data
        doc.context["_file_data_size"] = len(data)
        self.stores.documents.add(doc)
        # Attach the bytes to the in-memory document so the extraction
        # stage can read them. The in-memory store keeps the same object
        # identity; the SQL store re-reads from storage_key on demand.
        if hasattr(self.stores.documents, "_memory"):
            doc.context["_file_data"] = mem_file_data

        # Section 17 metrics: upload count + duplicate detection
        self.stores.metrics.record(
            "uploads.total", 1.0, "count", "upload", tenant_id,
            document_id=doc_id, actor_id=user_id,
            tags={"filename": filename, "mime_type": mime_type},
        )
        if existing is not None:
            self.stores.metrics.record(
                "uploads.duplicate", 1.0, "count", "duplicate", tenant_id,
                document_id=existing.id, actor_id=user_id,
                tags={"duplicate_of": doc_id},
            )

        self._audit(
            "document.uploaded", "document", doc_id,
            tenant_id, user_id, "user", f"CORR-{uuid.uuid4().hex[:8]}",
            {"filename": filename, "mime_type": mime_type,
             "size_bytes": len(data), "sha256": sha256},
        )

        return {
            "document": doc.to_dict(),
            "duplicate": False,
            "no_university_records_modified": True,
            "note": (
                "Document received and quarantined. No university records "
                "have been modified. Processing has been queued."
            ),
        }

    def get_document(self, doc_id: str,
                     tenant_id: str) -> Optional[SourceDocument]:
        doc = self.stores.documents.get(doc_id)
        if doc is None or doc.tenant_id != tenant_id:
            return None
        return doc

    def list_documents(self, tenant_id: str,
                      status: Optional[str] = None,
                      limit: int = 50) -> List[Dict[str, Any]]:
        """Return the tenant's documents (most recent first), optionally
        filtered by status. Each item is the SourceDocument dict plus a
        derived ``processing_runs`` count so the UI can show real
        lifecycle state without a second round-trip per document."""
        docs = self.stores.documents.list_by_tenant(tenant_id)
        docs.sort(key=lambda d: d.created_at or "", reverse=True)
        out: List[Dict[str, Any]] = []
        for d in docs:
            if status is not None and d.status != status:
                continue
            runs = self.stores.runs.list_by_document(d.id)
            item = d.to_dict()
            item["processing_runs"] = len(runs)
            out.append(item)
            if len(out) >= limit:
                break
        return out

    def document_status(self, doc_id: str,
                       tenant_id: str) -> Dict[str, Any]:
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")
        runs = self.stores.runs.list_by_document(doc_id)
        latest_run = runs[-1] if runs else None
        return {
            "document": doc.to_dict(),
            "processing_runs": len(runs),
            "latest_run": latest_run.to_dict() if latest_run else None,
        }

    def document_pages(self, doc_id: str,
                       tenant_id: str) -> List[Dict[str, Any]]:
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")
        runs = self.stores.runs.list_by_document(doc_id)
        results: List[Dict[str, Any]] = []
        for run in runs:
            for artifact in self.stores.extraction.list_by_run(run.id):
                results.append({
                    **artifact.to_dict(),
                    "run_id": run.id,
                    "run_status": run.status,
                })
        return results

    def document_history(self, doc_id: str,
                         tenant_id: str) -> List[Dict[str, Any]]:
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")
        events = self.stores.audit.list_by_aggregate(
            "document", doc_id)
        return [e.to_dict() for e in events]

    # =========================================================================
    # Stage B — Processing pipeline
    # =========================================================================
    def start_processing(
        self,
        doc_id: str,
        tenant_id: str,
        user_id: str,
        force: bool = False,
    ) -> Dict[str, Any]:
        """Enqueue a processing job for this document.

        Creates the processing run record and enqueues a job to the
        durable job queue. Returns immediately with the job_id; the
        actual pipeline runs via a background worker, or inline
        through start_processing_sync() / POST .../process/sync.
        """
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")

        # If already processing, return the current run
        active_runs = [
            r for r in self.stores.runs.list_by_document(doc_id)
            if r.status in ("pending", "running")
        ]
        if active_runs and not force:
            return {
                "already_running": True,
                "run": active_runs[-1].to_dict(),
            }

        run_number = self.stores.runs.next_run_number(doc_id)
        run_id = new_run_id()
        correlation_id = f"CORR-{uuid.uuid4().hex[:8]}"

        run = ProcessingRun(
            id=run_id,
            document_id=doc_id,
            tenant_id=tenant_id,
            run_number=run_number,
            pipeline_version=PIPELINE_VERSION,
            status="pending",
            stages={},
            error_code=None,
            started_at=datetime.now(timezone.utc).isoformat(),
            completed_at=None,
            correlation_id=correlation_id,
        )
        self.stores.runs.add(run)

        # Section 17 metrics: processing run started
        self.stores.metrics.record(
            "processing.runs.started", 1.0, "count", "processing",
            tenant_id, document_id=doc_id, run_id=run_id,
            actor_id=user_id,
            tags={"run_number": str(run_number)},
        )

        job = Job(
            job_id=f"JOB-{run_id}",
            document_id=doc_id,
            run_id=run_id,
            task="process_document",
            attempt=0,
            max_attempts=5,
            correlation_id=correlation_id,
            payload={"tenant_id": tenant_id, "user_id": user_id},
        )
        self.job_queue.store.enqueue(job)

        return {
            "run": run.to_dict(),
            "job_id": job.job_id,
            "status": "queued",
            "message": "Processing job enqueued. Use /process/sync to run inline, or let the background worker process it asynchronously.",
        }

    def _run_pipeline(
        self,
        doc_id: str,
        tenant_id: str,
        user_id: str,
        force: bool = False,
        run_id: Optional[str] = None,
        correlation_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Run the document processing pipeline synchronously.

        This is the pipeline body extracted from start_processing.
        It can reuse an existing run_id (created by start_processing
        when enqueueing a job), or create a new run when run_id is
        None.
        """
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")

        # If already processing, return the current run
        active_runs = [
            r for r in self.stores.runs.list_by_document(doc_id)
            if r.status in ("pending", "running")
        ]
        if active_runs and not force:
            return {
                "already_running": True,
                "run": active_runs[-1].to_dict(),
            }

        if run_id is None:
            run_number = self.stores.runs.next_run_number(doc_id)
            run_id = new_run_id()
            correlation_id = correlation_id or f"CORR-{uuid.uuid4().hex[:8]}"
            run = ProcessingRun(
                id=run_id,
                document_id=doc_id,
                tenant_id=tenant_id,
                run_number=run_number,
                pipeline_version=PIPELINE_VERSION,
                status="pending",
                stages={},
                error_code=None,
                started_at=datetime.now(timezone.utc).isoformat(),
                completed_at=None,
                correlation_id=correlation_id,
            )
            self.stores.runs.add(run)
        else:
            run = self.stores.runs.get(run_id)
            if run is None:
                raise DocumentIntelligenceError(
                    "NOT_FOUND", f"run not found: {run_id}")

        self._processing_event(
            doc_id, run_id, "security_check", "running",
            "Security scan started")

        # ---- Security check ---------------------------------------------------
        # Size limit: 50 MB
        MAX_SIZE = 50 * 1024 * 1024
        if doc.size_bytes > MAX_SIZE:
            self.stores.runs.update_stage(
                run_id, "security_check", "failed",
                {"error": f"File exceeds {MAX_SIZE // (1024*1024)} MB limit"})
            self.stores.runs.complete(run_id, "failed", "FILE_TOO_LARGE")
            self.stores.documents.update_status(
                doc_id, DocumentStatus.FAILED.value)
            self._processing_event(
                doc_id, run_id, "security_check", "failed",
                "File exceeds size limit")
            return {"run": run.to_dict(), "error": "FILE_TOO_LARGE"}

        # Malware / security scan via the pluggable scanner.  The
        # document stays quarantined until this reports clean; a
        # blocked scan keeps it quarantined and marks the run blocked.
        #
        # Order of checks in this stage:
        #   1. Size limit (above)
        #   2. File-type verification — the actual bytes must match the
        #      claimed MIME type or the document is quarantined with
        #      FILETYPE_MISMATCH.  This runs *first* because it is
        #      cheap and catches the most common attacker pattern
        #      (a binary masquerading as a text document).
        #   3. Malware scan — runs only when the scanner is configured
        #      (CLAMAV_HOST set, or an explicit backend supplied).  An
        #      unconfigured scanner is not a failure; the stage simply
        #      skips the malware check and lets the pipeline continue.
        file_data = doc.context.get("_file_data") or b""

        # ---- File-type verification -------------------------------------------
        ft_check = self.filetype_verifier.verify(file_data, doc.mime_type)
        if not ft_check.ok:
            self.stores.runs.update_stage(
                run_id, "security_check", "blocked",
                {"error_code": "FILETYPE_MISMATCH",
                 "claimed": doc.mime_type,
                 "detected": ft_check.detected_type,
                 "method": ft_check.method})
            self.stores.runs.complete(run_id, "blocked",
                                     "FILETYPE_MISMATCH")
            self._processing_event(
                doc_id, run_id, "security_check", "blocked",
                f"File-type verification detected "
                f"{ft_check.detected_type}, claimed {doc.mime_type}")
            # Document stays quarantined
            return {"run": run.to_dict(), "error": "FILETYPE_MISMATCH"}

        # ---- Malware scan (only when configured) ------------------------------
        scan: Optional[ScanResult] = None
        scan_blocked: Optional[str] = None

        # Decide whether to run the malware stage at all.  A NoOpScanner
        # always reports clean; a ClamAVScanner is only active when it
        # has a configured backend (CLAMAV_HOST env var or explicit host
        # different from the default).
        run_malware_stage = True
        if isinstance(self.scanner, ClamAVScanner):
            run_malware_stage = self.scanner.is_configured()

        if run_malware_stage:
            try:
                scan = self.scanner.scan(file_data, doc.filename, doc.mime_type)
            except ScannerUnavailable as exc:
                # The daemon was configured but is unreachable.  We do
                # not crash the pipeline; we keep the document quarantined
                # and mark the run blocked so the file is never processed.
                scan_blocked = "MALWARE_SCAN_BLOCKED"
                scan_detail = str(exc)
            except BlockedExtraction as exc:
                scan_blocked = exc.blocked_code

        if scan_blocked is not None:
            self.stores.runs.update_stage(
                run_id, "security_check", "blocked",
                {"scanner": self.scanner.scanner_id,
                 "error_code": scan_blocked})
            self.stores.runs.complete(run_id, "blocked", scan_blocked)
            self._processing_event(
                doc_id, run_id, "security_check", "blocked",
                f"Malware scan blocked: {scan_blocked}")
            return {"run": run.to_dict(), "error": scan_blocked}

        if scan is not None and not scan.clean:
            self.stores.runs.update_stage(
                run_id, "security_check", "failed",
                {"scanner": scan.scanner, **scan.detail})
            self.stores.runs.complete(run_id, "failed", "MALWARE_DETECTED")
            self.stores.documents.update_status(
                doc_id, DocumentStatus.BLOCKED.value)
            self._processing_event(
                doc_id, run_id, "security_check", "failed",
                "Malware detected; document blocked")
            return {"run": run.to_dict(), "error": "MALWARE_DETECTED"}

        # Belt-and-braces: the existing content sniffing check below
        # still runs and catches mismatches the magic-byte table does
        # not cover (it returns None for recognisable bytes, so it
        # only fires on clear CSV/PDF/ZIP mismatches that the
        # FiletypeVerifier above already handles).  Kept for
        # backwards compatibility with older deployments that did not
        # have a FiletypeVerifier instance.
        sniffed = _sniff_mime(file_data, doc.filename)
        if sniffed is not None and sniffed != doc.mime_type:
            self.stores.runs.update_stage(
                run_id, "security_check", "blocked",
                {"error": "CONTENT_TYPE_MISMATCH",
                 "claimed": doc.mime_type, "detected": sniffed})
            self.stores.runs.complete(run_id, "blocked",
                                     "CONTENT_TYPE_MISMATCH")
            # keep quarantined
            self._processing_event(
                doc_id, run_id, "security_check", "blocked",
                f"Content sniffing detected {sniffed}, "
                f"claimed {doc.mime_type}")
            return {"run": run.to_dict(), "error": "CONTENT_TYPE_MISMATCH"}

        self.stores.runs.update_stage(run_id, "security_check", "complete")
        self._processing_event(
            doc_id, run_id, "security_check", "complete",
            "Security scan passed")
        # Clean scan: move quarantined -> accepted
        self.stores.documents.update_status(
            doc_id, DocumentStatus.ACCEPTED.value)
        # then advance to processing for the rest of the pipeline
        self.stores.documents.update_status(
            doc_id, DocumentStatus.PROCESSING.value)
        # ---- Text extraction ---------------------------------------------------
        self._processing_event(
            doc_id, run_id, "text_extraction", "running",
            "Extracting text and tables")
        try:
            extraction = extract_document(
                data=file_data,
                mime_type=doc.mime_type,
                filename=doc.filename,
            )
            if extraction.blocked:
                self.stores.runs.update_stage(
                    run_id, "text_extraction", "blocked",
                    {"error_code": extraction.blocked_code,
                     "reason": extraction.blocked_reason})
                # Extraction is blocked but the pipeline can continue
                # with manual mapping — mark as blocked, not failed
                self.stores.runs.complete(run_id, "blocked",
                                          extraction.blocked_code)
                self.stores.documents.update_status(
                    doc_id, DocumentStatus.NEEDS_REVIEW.value)
                self._processing_event(
                    doc_id, run_id, "text_extraction", "blocked",
                    extraction.blocked_reason,
                    {"error_code": extraction.blocked_code})

                # Section 17 metrics: OCR failure
                self.stores.metrics.record(
                    "ocr.failure", 1.0, "count", "ocr",
                    tenant_id, document_id=doc_id, run_id=run_id,
                    provider="ocr-engine", model="tesseract-like",
                    tags={"error_code": extraction.blocked_code},
                )
                return {
                    "run": run.to_dict(),
                    "blocked": True,
                    "blocked_code": extraction.blocked_code,
                    "note": "Extraction requires an external dependency. "
                            "Use manual mapping to proceed.",
                }

            artifact_count = extraction.to_artifacts(
                run_id, doc_id, self.stores.extraction)
            doc.page_count = len(extraction.pages)

            # Section 17 metrics: OCR success
            self.stores.metrics.record(
                "ocr.success", 1.0, "count", "ocr",
                tenant_id, document_id=doc_id, run_id=run_id,
                provider="ocr-engine", model="tesseract-like",
            )
            # Page-count limit: mark over-limit documents blocked
            MAX_PAGES = 500
            if doc.page_count > MAX_PAGES:
                self.stores.runs.update_stage(
                    run_id, "text_extraction", "blocked",
                    {"error": f"Document exceeds {MAX_PAGES} page limit",
                     "page_count": doc.page_count})
                self.stores.runs.complete(
                    run_id, "blocked", "PAGE_COUNT_LIMIT")
                self.stores.documents.update_status(
                    doc_id, DocumentStatus.BLOCKED.value)
                self._processing_event(
                    doc_id, run_id, "text_extraction", "blocked",
                    f"Document exceeds {MAX_PAGES} page limit")
                return {"run": run.to_dict(), "error": "PAGE_COUNT_LIMIT"}
            self.stores.runs.update_stage(
                run_id, "text_extraction", "complete",
                {"artifacts_created": artifact_count,
                 "pages": len(extraction.pages),
                 "tables": len(extraction.tables)})
            self._processing_event(
                doc_id, run_id, "text_extraction", "complete",
                f"Extracted {len(extraction.pages)} pages, "
                f"{len(extraction.tables)} tables")

        except Exception as exc:
            self.stores.runs.update_stage(
                run_id, "text_extraction", "failed", {"error": str(exc)})
            self.stores.runs.complete(run_id, "failed", "EXTRACTION_FAILED")
            self.stores.documents.update_status(
                doc_id, DocumentStatus.FAILED.value)
            self._processing_event(
                doc_id, run_id, "text_extraction", "failed", str(exc))
            raise DocumentIntelligenceError(
                "EXTRACTION_FAILED", str(exc)) from exc

        # ---- Evidence / provenance -------------------------------------------
        # One EvidenceRecord per extracted table cell, so any proposed value
        # can be traced back to its source location in the document.
        self._populate_extraction_evidence(run_id, doc_id)

        # ---- LLM understanding (optional) -------------------------------------
        self._processing_event(
            doc_id, run_id, "llm_understanding", "running",
            "Running LLM classification")
        llm_blocked = False
        if self.llm.is_configured():
            try:
                modules = [m.module for m in
                          self.stores.module_registry.list()]
                content_pages = self.stores.extraction.list_by_run(run_id)
                text_preview = " ".join(
                    str(a.content)[:500] for a in content_pages[:5]
                )
                t0 = time.time()
                classification = _async_run(self.llm.classify_document(
                    text_preview, modules))
                llm_latency_ms = (time.time() - t0) * 1000.0
                provider = self.llm.provider_id() or "unknown"

                # Section 17 metrics: LLM usage/latency
                self.stores.metrics.record(
                    "llm.latency", llm_latency_ms, "ms", "llm_usage",
                    tenant_id, document_id=doc_id, run_id=run_id,
                    actor_id="system", provider=provider,
                    tags={"task": "document.classify"},
                )

                # Record the result (advisory only)
                from .contracts import IntelligenceResult
                self.stores.intelligence.add(IntelligenceResult(
                    id=new_audit_id(),
                    processing_run_id=run_id,
                    document_id=doc_id,
                    provider=provider,
                    model="unknown",
                    prompt_version="1.0",
                    task="document.classify",
                    result_json=classification,
                    status="completed",
                    created_at=datetime.now(timezone.utc).isoformat(),
                ))
                self.stores.runs.update_stage(
                    run_id, "llm_understanding", "complete",
                    {"classification": classification.get("document_type")})
            except LLMUnavailableError:
                llm_blocked = True
                self.stores.runs.update_stage(
                    run_id, "llm_understanding", "blocked",
                    {"error": "BLOCKED_PROVIDER_UNAVAILABLE"})

                # Section 17 metrics: provider unavailable
                self.stores.metrics.record(
                    "provider.availability", 0.0, "count", "llm_usage",
                    tenant_id, document_id=doc_id, run_id=run_id,
                    actor_id="system",
                    tags={"task": "document.classify",
                          "error": "provider_unavailable"})
            except Exception as exc:
                llm_blocked = True
                self.stores.runs.update_stage(
                    run_id, "llm_understanding", "blocked",
                    {"error": str(exc)})

                # Section 17 metrics: provider unavailable
                self.stores.metrics.record(
                    "provider.availability", 0.0, "count", "llm_usage",
                    tenant_id, document_id=doc_id, run_id=run_id,
                    actor_id="system",
                    tags={"task": "document.classify", "error": str(exc)})
        else:
            llm_blocked = True
            self.stores.runs.update_stage(
                run_id, "llm_understanding", "blocked",
                {"error": "BLOCKED_PROVIDER_UNAVAILABLE",
                 "note": "No LLM provider configured. "
                          "Use manual mapping."})

            # Section 17 metrics: provider unavailable
            self.stores.metrics.record(
                "provider.availability", 0.0, "count", "llm_usage",
                tenant_id, document_id=doc_id, run_id=run_id,
                actor_id="system",
                tags={"task": "document.classify",
                      "error": "provider_not_configured"})

        # ---- Schema mapping ----------------------------------------------------
        # Without an LLM, the mapping step is deferred to manual input
        self._processing_event(
            doc_id, run_id, "schema_mapping", "running",
            "Schema mapping")
        if llm_blocked:
            self.stores.runs.update_stage(
                run_id, "schema_mapping", "blocked",
                {"note": "Awaiting manual mapping input"})
            self._processing_event(
                doc_id, run_id, "schema_mapping", "blocked",
                "Manual mapping required (LLM unavailable)")
        else:
            # LLM is available — but we still require deterministic
            # validation before any change set is created
            self.stores.runs.update_stage(
                run_id, "schema_mapping", "complete",
                {"method": "llm_assisted"})

        # ---- Validation ----------------------------------------------------------
        # (No change set yet at this stage; validation runs at
        #  change-set creation time)
        self.stores.runs.update_stage(run_id, "validation", "pending")

        # ---- Preview generation ---------------------------------------------------
        self.stores.runs.update_stage(
            run_id, "preview_generation", "pending")

        # ---- Complete the run ------------------------------------------------------
        self.stores.runs.complete(run_id, "completed")
        self.stores.documents.update_status(
            doc_id, DocumentStatus.PREVIEW_READY.value)

        # Section 17 metrics: processing latency
        self.stores.metrics.record(
            "processing.latency",
            (datetime.now(timezone.utc)
             - datetime.fromisoformat(run.started_at)).total_seconds() * 1000,
            "ms", "document_processing",
            tenant_id, document_id=doc_id, run_id=run_id,
            actor_id=user_id,
        )

        # Original-document immutability: the raw bytes were used for
        # extraction only. Removing the key prevents any downstream
        # step (LLM, mapping, execution) from re-reading the file data
        # and mutating the stored document object.
        doc.context.pop("_file_data", None)

        self._processing_event(
            doc_id, run_id, "pipeline", "complete",
            "Processing pipeline completed. "
            "Manual mapping or LLM-assisted mapping required to create "
            "a change set.")

        return {
            "run": run.to_dict(),
            "llm_blocked": llm_blocked,
            "document_status": self.stores.documents.get(doc_id).status,
        }

    def process_job(self, job: Job) -> Dict[str, Any]:
        """Run the pipeline for a single Job (used by the background
        worker and the /process/sync endpoint)."""
        tenant_id = job.payload.get("tenant_id", "")
        user_id = job.payload.get("user_id", "")
        return self._run_pipeline(
            doc_id=job.document_id,
            tenant_id=tenant_id,
            user_id=user_id,
            force=True,
            run_id=job.run_id,
            correlation_id=job.correlation_id,
        )

    def start_processing_sync(
        self,
        doc_id: str,
        tenant_id: str,
        user_id: str,
        force: bool = False,
    ) -> Dict[str, Any]:
        """Enqueue a processing job and immediately run it inline.

        This is the /process/sync path used by tests and the E2E
        acceptance test.
        """
        enq = self.start_processing(doc_id, tenant_id, user_id, force=force)
        if enq.get("already_running"):
            return enq
        job = self.job_queue.get(enq["job_id"])
        if job is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"job not found: {enq['job_id']}")
        result = self.process_job(job)
        result["job_id"] = job.job_id
        return result

    def reprocess_document(self, doc_id: str, tenant_id: str,
                           user_id: str) -> Dict[str, Any]:
        """Force a new processing run for the document."""
        return self.start_processing(doc_id, tenant_id, user_id, force=True)

    def cancel_processing(self, doc_id: str,
                           tenant_id: str) -> Dict[str, Any]:
        """Cancel any active processing run for this document."""
        runs = self.stores.runs.list_by_document(doc_id)
        cancelled = []
        for run in runs:
            if run.status in ("pending", "running"):
                self.stores.runs.complete(run.id, "cancelled", "USER_CANCEL")
                cancelled.append(run.id)
        if cancelled:
            self.stores.documents.update_status(
                doc_id, DocumentStatus.UPLOADED.value)
        return {"cancelled_runs": cancelled}

    # =========================================================================
    # Manual / LLM-assisted mapping → change-set creation
    # =========================================================================
    def map_and_create_change_set(
        self,
        doc_id: str,
        tenant_id: str,
        user_id: str,
        target_module: str,
        operations: List[Dict[str, Any]],
        existing_records: Optional[Dict[str, Any]] = None,
        correlation_id: str = "",
        capabilities: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Create a draft change set from manually specified (or
        LLM-assisted) mappings.

        `operations` must contain registered entity names and field
        names from the module registry. Unknown entities or fields
        will produce critical validation findings that block
        submission."""
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")

        cs = self.change_sets.create_draft(
            document_id=doc_id,
            tenant_id=tenant_id,
            target_module=target_module,
            operations=operations,
            created_by=user_id,
            correlation_id=correlation_id,
        )

        # Link source evidence back to the proposed operations so the
        # provenance chain (extracted cell -> proposed field -> validation
        # finding) is preserved. This stamps module/entity/field_name and the
        # operation/change-set ids onto each referenced EvidenceRecord.
        self._link_change_set_evidence(cs)

        # Run validation immediately. Only attach capabilities when they were
        # actually provided; an absent capabilities key means no capability
        # info at all (internal jobs) and skips RBAC entirely. An empty list
        # means a real user with no grants, which still enforces RBAC.
        user = {"user_id": user_id, "tenant_id": tenant_id}
        if capabilities is not None:
            user["capabilities"] = capabilities
        findings = self.change_sets.revalidate(
            cs.id, existing_records=existing_records, user=user)
        for finding in findings:
            self.stores.validation.add(finding)
        # Back-fill the evidence side of the provenance chain with the
        # validation findings that touch each evidence record.
        self._attach_findings_to_evidence(cs, findings)

        blocking = [f for f in findings
                    if f.severity in ("critical", "error")]

        # Section 17 metrics: validation
        self.stores.metrics.record(
            "validation.findings", len(findings), "count", "validation",
            tenant_id, document_id=doc_id, change_set_id=cs.id,
            actor_id=user_id,
            tags={"blocking": str(len(blocking)), "module": target_module},
        )
        missing = [f for f in findings
                   if f.rule_id.startswith("required_field_missing")]
        if missing:
            self.stores.metrics.record(
                "validation.missing_fields", len(missing), "count", "validation",
                tenant_id, document_id=doc_id, change_set_id=cs.id,
                actor_id=user_id,
            )

        return {
            "change_set": cs.to_dict(),
            "validation_findings": [f.to_dict() for f in findings],
            "blocking_findings": len(blocking),
            "preview_ready": len(blocking) == 0,
        }

    def _link_change_set_evidence(self, cs: "ChangeSet") -> None:
        """Stamp module/entity/field_name + operation link onto evidence
        records referenced by each operation in the change set."""
        runs = self.stores.runs.list_by_document(cs.document_id)
        run_id = runs[-1].id if runs else None
        for op in cs.operations:
            refs = op.evidence_refs or []
            if not refs:
                continue
            after = op.after_json or {}
            # For create ops, every field value traces back to the same cell
            # evidence; for update, the changed fields trace to their refs.
            self.evidence_linker.link_operation(
                run_id=run_id,
                document_id=cs.document_id,
                module=cs.target_module,
                entity=op.target_entity,
                change_set_id=cs.id,
                operation_id=op.id,
                field="",
                value=after,
                evidence_refs=list(refs),
            )

    def _attach_findings_to_evidence(
        self, cs: "ChangeSet", findings: List[Any]) -> None:
        """Record which validation findings reference each evidence record.

        A finding whose `evidence_ref` matches an evidence record id (or whose
        field_path/field appears among the operation's evidence refs) is
        linked onto that record's `finding_ids`."""
        ev_store = self.stores.evidence
        linked = ev_store.list_by_change_set(cs.id)
        by_id = {r.id: r for r in linked}
        if not by_id:
            return
        for finding in findings:
            ref = getattr(finding, "evidence_ref", None)
            if not ref:
                continue
            for ev in by_id.values():
                if ev.id == ref or ref in (ev.source_ref or ""):
                    if finding.id not in ev.finding_ids:
                        ev.finding_ids.append(finding.id)
                    ev_store.add(ev)

    def list_change_sets(self, tenant_id: str,
                        status: Optional[str] = None,
                        limit: int = 50) -> List[Dict[str, Any]]:
        """Return the tenant's change sets (most recent first), optionally
        filtered by status. Each item is the ChangeSet dict plus an
        ``op_count`` so the UI can show the real operation volume
        without fetching every change set."""
        cses = self.stores.change_sets.list_by_tenant(tenant_id, status=status)
        cses.sort(key=lambda c: c.created_at or "", reverse=True)
        out: List[Dict[str, Any]] = []
        for c in cses[:limit]:
            item = c.to_dict(include_operations=False)
            item["op_count"] = len(c.operations)
            out.append(item)
        return out

    def get_change_set(
        self,
        cs_id: str,
        tenant_id: str,
    ) -> Dict[str, Any]:
        cs = self.stores.change_sets.get(cs_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"change set not found: {cs_id}")

        findings = self.stores.validation.list_by_document(cs.document_id)
        ops = []
        for op in cs.operations:
            op_findings = [
                f.to_dict() for f in findings
                if f.rule_id.startswith("required_field_missing")
            ]
            ops.append({
                **op.to_dict(),
                "diff": _op_diff(op),
                "findings": op_findings,
            })

        return {
            "change_set": cs.to_dict(include_operations=False),
            "operations": ops,
            "validation_findings": [f.to_dict() for f in findings],
            "op_count": cs.op_count,
            "snapshot_hash": cs.snapshot_hash,
            "version": cs.version,
            "status": cs.status,
        }

    def diff_change_set(self, cs_id: str,
                        tenant_id: str) -> Dict[str, Any]:
        cs = self.stores.change_sets.get(cs_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"change set not found: {cs_id}")
        return {
            "change_set_id": cs.id,
            "version": cs.version,
            "target_module": cs.target_module,
            "ops": [_op_diff(op) for op in cs.operations],
        }

    def edit_change_set_operation(
        self,
        cs_id: str,
        operation_id: str,
        updates: Dict[str, Any],
        tenant_id: str,
        user_id: str,
    ) -> Dict[str, Any]:
        cs = self.stores.change_sets.get(cs_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"change set not found: {cs_id}")
        updated = self.change_sets.edit_operation(cs_id, operation_id, updates)
        user = {"user_id": user_id, "tenant_id": tenant_id}
        findings = self.change_sets.revalidate(cs_id, user=user)
        for f in findings:
            self.stores.validation.add(f)
        return {
            "change_set": updated.to_dict(),
            "validation_findings": [f.to_dict() for f in findings],
        }

    def revalidate_change_set(
        self,
        cs_id: str,
        tenant_id: str,
        user_id: str,
        existing_records: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        cs = self.stores.change_sets.get(cs_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"change set not found: {cs_id}")
        user = {"user_id": user_id, "tenant_id": tenant_id}
        findings = self.change_sets.revalidate(cs_id, existing_records, user=user)
        for f in findings:
            self.stores.validation.add(f)
        blocking = [f for f in findings if f.severity in ("critical", "error")]
        return {
            "findings": [f.to_dict() for f in findings],
            "blocking": len(blocking),
        }

    def submit_change_set(
        self,
        cs_id: str,
        tenant_id: str,
        user_id: str,
    ) -> Dict[str, Any]:
        cs = self.stores.change_sets.get(cs_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"change set not found: {cs_id}")

        # Pass blocking findings to the engine so submission is gated
        findings = self.stores.validation.list_by_document(cs.document_id)
        try:
            self.change_sets.submit(cs_id, blocking_findings=findings)
        except ChangeSetError as exc:
            raise DocumentIntelligenceError("BLOCKED_VALIDATION", str(exc)) from exc
        cs = self.stores.change_sets.get(cs_id)  # re-fetch after submit

        self._audit(
            "changeset.submitted", "change_set", cs_id,
            tenant_id, user_id, "user", "",
            {"version": cs.version, "snapshot_hash": cs.snapshot_hash[:32]},
        )
        self.stores.documents.update_status(
            cs.document_id, DocumentStatus.AWAITING_APPROVAL.value)
        return {
            "change_set": cs.to_dict(include_operations=False),
            "status": cs.status,
        }

    def reject_change_set(
        self,
        cs_id: str,
        tenant_id: str,
        user_id: str,
        reason: str = "",
    ) -> Dict[str, Any]:
        cs = self.stores.change_sets.get(cs_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"change set not found: {cs_id}")
        self.change_sets.reject(cs_id, reason)
        cs = self.stores.change_sets.get(cs_id)
        self._audit(
            "changeset.rejected", "change_set", cs_id,
            tenant_id, user_id, "user", "",
            {"reason": reason},
        )
        return {"change_set": cs.to_dict(include_operations=False)}

    # =========================================================================
    # Stage D — Approval
    # =========================================================================
    def list_pending_approvals(self, tenant_id: str) -> List[Dict[str, Any]]:
        pending = self.approvals.list_pending(tenant_id)

        # Section 17 metrics: approval backlog
        self.stores.metrics.record(
            "approval.backlog", len(pending), "count", "approval",
            tenant_id,
        )
        return pending

    def get_approval(self, approval_id: str,
                     tenant_id: str) -> Dict[str, Any]:
        ap = self.stores.approvals.get(approval_id)
        if ap is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"approval not found: {approval_id}")
        cs = self.stores.change_sets.get(ap.change_set_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "FORBIDDEN", "approval belongs to another tenant")
        return {
            **ap.to_dict(),
            "change_set": cs.to_dict(include_operations=False),
            "risk_tier": self.approvals.risk_tier(cs),
        }

    def request_approval(
        self,
        cs_id: str,
        tenant_id: str,
        approver_id: str,
        approver_role: str,
        submitter_id: str,
    ) -> Dict[str, Any]:
        cs = self.stores.change_sets.get(cs_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"change set not found: {cs_id}")
        if cs.status not in (ChangeSetStatus.SUBMITTED.value,
                             ChangeSetStatus.CHANGES_REQUESTED.value):
            raise DocumentIntelligenceError(
                "INVALID_STATUS",
                f"change set must be SUBMITTED or CHANGES_REQUESTED "
                f"(current: {cs.status})")
        ap = self.approvals.request_approval(
            cs, approver_id, approver_role, submitter_id)
        self._audit(
            "approval.requested", "approval", ap.id,
            tenant_id, approver_id, "user", "",
            {"change_set_id": cs_id, "version": cs.version},
        )

        # Section 17 metrics: approval backlog / request
        self.stores.metrics.record(
            "approval.requests", 1.0, "count", "approval",
            tenant_id, document_id=cs.document_id, change_set_id=cs_id,
            actor_id=approver_id,
        )

        return ap.to_dict()

    def approve(self, approval_id: str, tenant_id: str,
                approver_role: str) -> Dict[str, Any]:
        ap = self.stores.approvals.get(approval_id)
        if ap is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"approval not found: {approval_id}")
        cs = self.stores.change_sets.get(ap.change_set_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "FORBIDDEN", "approval belongs to another tenant")

        updated_ap = self.approvals.approve(approval_id, approver_role)
        cs = self.stores.change_sets.get(ap.change_set_id)
        self._audit(
            "approval.granted", "approval", approval_id,
            tenant_id, ap.approver_id, "user", "",
            {"change_set_id": ap.change_set_id,
             "version": cs.version if cs else 0},
        )

        # Section 17 metrics: approval success
        self.stores.metrics.record(
            "approval.success", 1.0, "count", "approval",
            tenant_id, document_id=cs.document_id,
            change_set_id=ap.change_set_id, execution_id=None,
            actor_id=ap.approver_id,
        )
        self.stores.documents.update_status(
            cs.document_id, DocumentStatus.APPROVED.value)
        return updated_ap.to_dict()

    def reject_approval(self, approval_id: str, tenant_id: str,
                         approver_role: str,
                         reason: str = "") -> Dict[str, Any]:
        ap = self.stores.approvals.get(approval_id)
        if ap is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"approval not found: {approval_id}")
        cs = self.stores.change_sets.get(ap.change_set_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "FORBIDDEN", "approval belongs to another tenant")
        updated_ap = self.approvals.reject(
            approval_id, approver_role, reason)
        cs = self.stores.change_sets.get(ap.change_set_id)

        # Section 17 metrics: approval rejection
        self.stores.metrics.record(
            "approval.rejected", 1.0, "count", "approval",
            tenant_id, document_id=cs.document_id,
            change_set_id=ap.change_set_id, actor_id=ap.approver_id,
        )
        self.stores.documents.update_status(
            cs.document_id, DocumentStatus.REJECTED.value)
        return updated_ap.to_dict()

    def request_changes_approval(self, approval_id: str,
                                  tenant_id: str,
                                  approver_role: str,
                                  notes: str = "") -> Dict[str, Any]:
        ap = self.stores.approvals.get(approval_id)
        if ap is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"approval not found: {approval_id}")
        cs = self.stores.change_sets.get(ap.change_set_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "FORBIDDEN", "approval belongs to another tenant")
        updated_ap = self.approvals.request_changes(
            approval_id, approver_role, notes)
        self.stores.documents.update_status(
            cs.document_id, DocumentStatus.CHANGES_REQUESTED.value)
        return updated_ap.to_dict()

    # =========================================================================
    # Stage E — Execution
    # =========================================================================
    def execute_change_set(
        self,
        cs_id: str,
        tenant_id: str,
        approver_role: str,
        idempotency_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        cs = self.stores.change_sets.get(cs_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"change set not found: {cs_id}")

        if cs.status != ChangeSetStatus.APPROVED.value:
            raise DocumentIntelligenceError(
                "NOT_APPROVED",
                f"Change set {cs_id} is in status '{cs.status}'. "
                "It must be APPROVED before execution.")

        self.stores.documents.update_status(
            cs.document_id, DocumentStatus.EXECUTION_QUEUED.value)
        self.stores.documents.update_status(
            cs.document_id, DocumentStatus.EXECUTING.value)

        try:
            exec_run = self.execution.execute(
                cs_id, approver_role, idempotency_key)
        except ExecutionError as exc:
            self.stores.documents.update_status(
                cs.document_id, DocumentStatus.EXECUTION_FAILED.value)

            # Section 17 metrics: execution failure (error path)
            self.stores.metrics.record(
                "execution.failure", 1.0, "count", "execution",
                tenant_id, document_id=cs.document_id,
                change_set_id=cs_id,
            )

            raise DocumentIntelligenceError(
                "EXECUTION_FAILED", str(exc)) from exc

        # Independent post-execution verification
        self.stores.documents.update_status(
            cs.document_id, DocumentStatus.VERIFYING.value)
        reconciliation = self.execution.reconcile(exec_run.id)

        all_verified = all(r["verified"] for r in reconciliation["results"])
        if all_verified and exec_run.failed == 0:
            self.stores.documents.update_status(
                cs.document_id, DocumentStatus.COMPLETED.value)

            # Section 17 metrics: execution success
            self.stores.metrics.record(
                "execution.success", 1.0, "count", "execution",
                tenant_id, document_id=cs.document_id,
                change_set_id=cs_id, execution_id=exec_run.id,
                tags={"succeeded": str(exec_run.succeeded),
                      "failed": str(exec_run.failed)},
            )
        else:
            self.stores.documents.update_status(
                cs.document_id, DocumentStatus.RECONCILIATION_REQUIRED.value)

            # Section 17 metrics: execution partial/failure
            self.stores.metrics.record(
                "execution.failure", 1.0, "count", "execution",
                tenant_id, document_id=cs.document_id,
                change_set_id=cs_id, execution_id=exec_run.id,
                tags={"succeeded": str(exec_run.succeeded),
                      "failed": str(exec_run.failed)},
            )

        # Section 17 metrics: reconciliation backlog
        self.stores.metrics.record(
            "reconciliation.backlog", len(reconciliation["results"]),
            "count", "execution",
            tenant_id, document_id=cs.document_id,
            change_set_id=cs_id, execution_id=exec_run.id,
        )

        self._audit(
            "execution.completed", "execution", exec_run.id,
            tenant_id, "system", "system", "",
            {
                "change_set_id": cs_id,
                "version": exec_run.change_set_version,
                "succeeded": exec_run.succeeded,
                "failed": exec_run.failed,
                "skipped": exec_run.skipped,
                "all_verified": all_verified,
            },
        )

        ops = self.stores.executions.list_operations(exec_run.id)
        return {
            "execution": exec_run.to_dict(),
            "operations": [o.to_dict() for o in ops],
            "verification": reconciliation,
            "document_status": self.stores.documents.get(
                cs.document_id).status,
        }

    def get_execution(self, exec_id: str,
                      tenant_id: str) -> Dict[str, Any]:
        exec_run = self.stores.executions.get_run(exec_id)
        if exec_run is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"execution not found: {exec_id}")
        cs = self.stores.change_sets.get(exec_run.change_set_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "FORBIDDEN", "execution belongs to another tenant")
        ops = self.stores.executions.list_operations(exec_id)
        return {
            "execution": exec_run.to_dict(),
            "operations": [o.to_dict() for o in ops],
        }

    def reconcile_execution(self, exec_id: str,
                            tenant_id: str) -> Dict[str, Any]:
        exec_run = self.stores.executions.get_run(exec_id)
        if exec_run is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"execution not found: {exec_id}")
        cs = self.stores.change_sets.get(exec_run.change_set_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "FORBIDDEN", "execution belongs to another tenant")
        return self.execution.reconcile(exec_id)

    def compensate_execution(self, exec_id: str,
                              tenant_id: str) -> Dict[str, Any]:
        exec_run = self.stores.executions.get_run(exec_id)
        if exec_run is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"execution not found: {exec_id}")
        cs = self.stores.change_sets.get(exec_run.change_set_id)
        if cs is None or cs.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "FORBIDDEN", "execution belongs to another tenant")
        result = self.execution.compensate(exec_id)
        self._audit(
            "execution.compensated", "execution", exec_id,
            tenant_id, "system", "system", "",
            result,
        )
        return result

    # =========================================================================
    # Admin / registry
    # =========================================================================
    def list_modules(self) -> List[Dict[str, Any]]:
        return [m.to_dict() for m in self.stores.module_registry.list()]

    def test_module_adapter(self, module_id: str, record_id: str) -> Dict[str, Any]:
        """Verify connectivity to a module write adapter by reading a
        known record. Returns the record or a 404-shaped response."""
        adapter = self.execution._registry
        rec = adapter.get(record_id)
        if rec is None:
            return {
                "module": module_id,
                "record_id": record_id,
                "ok": False,
                "error": "NOT_FOUND",
                "message": f"Record {record_id} not found in module {module_id}",
            }
        return {
            "module": module_id,
            "record_id": record_id,
            "ok": True,
            "record": rec,
        }

    def get_module_schema(self, module_id: str) -> Optional[Dict[str, Any]]:
        mod = self.stores.module_registry.get(module_id)
        return mod.to_dict() if mod else None

    def register_module(self, module: Dict[str, Any]) -> Dict[str, Any]:
        """Register a new module entity. Only admin can call this;
        the LLM can never call this endpoint."""
        entities = []
        for ent in module.get("entities", []):
            entities.append(ModuleEntitySchema(
                module=module["module"],
                entity=ent["name"],
                description=ent.get("description", ""),
                schema_version=ent.get("schemaVersion", 1),
                operations=ent.get("operations", ["create", "update"]),
                required_fields=ent.get("requiredFields", []),
                optional_fields=ent.get("optionalFields", []),
                field_types=ent.get("fieldTypes", {}),
                enum_values=ent.get("enumValues", {}),
                validation_rules=ent.get("validationRules", []),
                json_schema=ent.get("jsonSchema", {}),
                relationships=ent.get("relationships", {}),
                required_permissions=ent.get("requiredPermissions", []),
                approval_policy=ent.get("approvalPolicy", ""),
                write_adapter=ent.get("writeAdapter", ""),
            ))
        registration = ModuleRegistration(
            module=module["module"],
            version=module.get("version", "1.0.0"),
            description=module.get("description", ""),
            entities=entities,
        )
        self.stores.module_registry.register(registration)
        self._audit(
            "module.registered", "module", module["module"],
            "__admin__", "admin", "system", "",
            {"entities": [e.entity for e in entities]},
        )
        return registration.to_dict()

    def list_policies(self) -> List[Dict[str, Any]]:
        return [p.to_dict() for p in self.approvals.list_policies()]

    def provider_status(self) -> Dict[str, Any]:
        return {
            "configured": self.llm.is_configured(),
            "provider": self.llm.provider_id(),
            "providers_stored": self.stores.providers.count(),
        }

    def set_llm_provider(
        self,
        provider: LLMProvider,
        config: Optional[LLMProviderConfig] = None,
    ) -> Dict[str, Any]:
        self.llm.set_provider(provider, config)
        if config:
            self.stores.providers.add(config)
        return self.provider_status()

    def audit_log(self, tenant_id: str,
                   limit: int = 50) -> List[Dict[str, Any]]:
        events = self.stores.audit.list_by_tenant(tenant_id, limit)
        return [e.to_dict() for e in events]

    def processing_events(self, doc_id: str,
                           limit: int = 100) -> List[Dict[str, Any]]:
        events = self.stores.processing_events.list_by_document(
            doc_id, limit)
        return [e.to_dict() for e in events]

    def _populate_extraction_evidence(
        self, run_id: str, doc_id: str) -> int:
        """Create one EvidenceRecord per table cell in the extracted
        artifacts. Returns the number of records created."""
        created = 0
        artifacts = self.stores.extraction.list_by_run(run_id)
        table_index = 0
        for artifact in artifacts:
            if artifact.artifact_type != "table":
                continue
            table = artifact.content if isinstance(artifact.content, dict) else {}
            headers = table.get("headers", [])
            rows = table.get("rows", [])
            for row_i, row in enumerate(rows):
                if not isinstance(row, (list, tuple)):
                    continue
                for col_i, cell in enumerate(row):
                    header = headers[col_i] if col_i < len(headers) else f"col_{col_i}"
                    text = str(cell)
                    record = EvidenceRecord(
                        id=new_evidence_id(),
                        document_id=doc_id,
                        processing_run_id=run_id,
                        page=artifact.page_number,
                        table=table_index,
                        row=row_i,
                        col=col_i,
                        sheet=table.get("sheet"),
                        original_text=text,
                        normalized_value=cell,
                        extraction_method="extraction",
                        field_path=f"table{table_index}.row{row_i}.{header}",
                    )
                    self.stores.evidence.add(record)
                    created += 1
            table_index += 1
        return created

    # =========================================================================
    # Evidence / provenance access
    # =========================================================================
    def get_evidence(self, doc_id: str,
                     tenant_id: str) -> Dict[str, Any]:
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")
        records = self.stores.evidence.list_by_document(doc_id)
        return {
            "document_id": doc_id,
            "count": len(records),
            "records": [r.to_dict() for r in records],
        }

    def get_validation_findings(self, doc_id: str,
                                tenant_id: str) -> Dict[str, Any]:
        """Read validation findings for a document (Section 5: validation read)."""
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")
        records = self.stores.validation.list_by_document(doc_id)
        return {
            "document_id": doc_id,
            "count": len(records),
            "records": [r.to_dict() for r in records],
        }

    def get_evidence_by_run(self, run_id: str,
                            tenant_id: str) -> Dict[str, Any]:
        run = self.stores.runs.get(run_id)
        if run is None or run.tenant_id != tenant_id:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"processing run not found: {run_id}")
        records = self.stores.evidence.list_by_run(run_id)
        return {
            "run_id": run_id,
            "document_id": run.document_id,
            "count": len(records),
            "records": [r.to_dict() for r in records],
        }

    def evidence_viewer(
        self,
        doc_id: str,
        tenant_id: str,
        change_set_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Provenance view: source evidence alongside the proposed database
        operations and the validation findings that touch each one.

        Every extracted field is traceable to its original source. Records
        are grouped by destination (module.entity.field_name) so the user
        sees, next to each normalized value, where it came from (page /
        table / row / col / sheet / cell / original text) and which change
        set operation and findings it feeds. The source -> value -> operation
        -> finding relationship is preserved end to end."""
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")

        if change_set_id:
            cs = self.stores.change_sets.get(change_set_id)
            if cs is None or cs.tenant_id != tenant_id:
                raise DocumentIntelligenceError(
                    "NOT_FOUND", f"change set not found: {change_set_id}")
            change_set = cs
        else:
            change_set = self.stores.change_sets.latest_for_document(doc_id)

        records = self.stores.evidence.list_by_document(doc_id)
        findings = self.stores.validation.list_by_document(doc_id)

        # Group evidence by destination key so the viewer can render the
        # original source next to the extracted value.
        groups: Dict[str, List[Dict[str, Any]]] = {}
        ungrouped: List[Dict[str, Any]] = []
        for rec in records:
            key = f"{rec.module}.{rec.entity}.{rec.field_name}" \
                if (rec.module and rec.entity and rec.field_name) else ""
            d = rec.to_dict()
            if key:
                groups.setdefault(key, []).append(d)
            else:
                ungrouped.append(d)

        # Operations from the change set (or all for the doc if none).
        if change_set is not None:
            ops = [op.to_dict() for op in change_set.operations]
        else:
            ops = []
        # Surface validation findings attached to the linked evidence so the
        # chain does not stop at the operation.
        finding_by_id = {f.id: f.to_dict() for f in findings}
        for d in ungrouped:
            d["findings"] = [finding_by_id[i] for i in d.get("finding_ids", [])
                             if i in finding_by_id]
        for group in groups.values():
            for d in group:
                d["findings"] = [finding_by_id[i] for i in d.get("finding_ids", [])
                                  if i in finding_by_id]

        return {
            "document": doc.to_dict(),
            "change_set_id": change_set.id if change_set else None,
            "change_set": change_set.to_dict() if change_set else None,
            "operations": ops,
            "findings": [f.to_dict() for f in findings],
            "evidence_by_destination": [
                {"destination": key, "records": group}
                for key, group in sorted(groups.items())
            ],
            "unmapped_evidence": ungrouped,
            "total_records": len(records),
        }

    # =========================================================================
    # Semantic mapping (LLM-assisted proposals, no auto change-set)
    # =========================================================================
    def map_document(
        self,
        doc_id: str,
        tenant_id: str,
        target_module: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Run LLM classification + schema mapping over the extracted
        artifacts. Returns a list of proposed operation dicts (same shape
        as `map_and_create_change_set` expects) plus a `status` field:

        - status="proposed" when the LLM is configured and all referenced
          module/entity pairs are registered.
        - status="requires_manual_review" when the LLM is unavailable or
          any proposal references an unregistered module/entity/field,
          with `reasons` listing every problem found.

        No change set is created; the caller confirms via the existing
        POST /change-sets endpoint."""
        doc = self.get_document(doc_id, tenant_id)
        if doc is None:
            raise DocumentIntelligenceError(
                "NOT_FOUND", f"document not found: {doc_id}")

        proposals: List[Dict[str, Any]] = []
        reasons: List[str] = []
        classification: Dict[str, Any] = {}

        # Gather extracted data for the LLM
        runs = self.stores.runs.list_by_document(doc_id)
        artifacts: List[Any] = []
        if runs:
            latest_run = runs[-1]
            artifacts = self.stores.extraction.list_by_run(latest_run.id)
        tables = [a.content for a in artifacts if a.artifact_type == "table"]
        extracted = {"tables": tables}

        # Classify (LLM-assisted module selection)
        modules = [m.module for m in self.stores.module_registry.list()]
        if target_module is None and self.llm.is_configured():
            text_preview = " ".join(
                str(a.content)[:500] for a in artifacts[:5])
            try:
                classification = _async_run(self.llm.classify_document(
                    text_preview, modules))
            except LLMUnavailableError:
                classification = {}
            except Exception as exc:  # noqa: BLE001
                reasons.append(f"classification failed: {exc}")
                classification = {}

        candidates = classification.get("candidate_modules", [])
        if target_module:
            candidates = [target_module]
        candidates = [m for m in candidates if m in modules]

        # Fetch schemas for the candidate modules
        schemas: List[Dict[str, Any]] = []
        for mod_id in candidates:
            mod = self.stores.module_registry.get(mod_id)
            if mod is not None:
                schemas.append(mod.to_dict())

        if self.llm.is_configured() and schemas:
            try:
                t0 = time.time()
                mapping = _async_run(self.llm.map_to_schema(
                    extracted, schemas))
                llm_latency_ms = (time.time() - t0) * 1000.0
                raw_mappings = mapping.get("mappings", [])

                # Section 17 metrics: LLM usage/latency
                self.stores.metrics.record(
                    "llm.latency", llm_latency_ms, "ms", "llm_usage",
                    tenant_id, document_id=doc_id,
                    actor_id="system",
                    provider=self.llm.provider_id() or "unknown",
                    tags={"task": "document.map_schema"},
                )
            except LLMUnavailableError as exc:
                return self._manual_review_result(
                    doc_id, proposals, [f"LLM unavailable: {exc}"],
                    classification)
            except Exception as exc:  # noqa: BLE001
                return self._manual_review_result(
                    doc_id, proposals, [f"mapping failed: {exc}"],
                    classification)
            for m in raw_mappings:
                module = m.get("module", "")
                entity = m.get("entity", "")
                op_type = m.get("operation", "create")
                fields = m.get("fields", {})
                # Verify against the module registry
                reg_entity = self.stores.module_registry.find_entity(
                    module, entity)
                if reg_entity is None:
                    reasons.append(
                        f"entity '{entity}' not registered in module "
                        f"'{module}'")
                    continue
                bad_fields = [f for f in fields
                              if f not in reg_entity.field_types]
                if bad_fields:
                    reasons.append(
                        f"unregistered field(s) {bad_fields} in entity "
                        f"'{entity}'")
                proposal = {
                    "target_module": module,
                    "target_entity": entity,
                    "operation_type": op_type,
                    "after_json": fields,
                    "evidence_refs": [
                        (e.get("ref", "") if isinstance(e, dict) else str(e))
                        for e in m.get("evidence", [])
                    ],
                }
                proposals.append(proposal)
        else:
            reasons.append(
                "LLM provider not configured; no automated mapping available")

        if reasons:
            return self._manual_review_result(
                doc_id, proposals, reasons, classification)

        return {
            "document_id": doc_id,
            "status": "proposed",
            "classification": classification,
            "operations": proposals,
            "note": (
                "Proposals only. Confirm via POST /change-sets to create "
                "a change set. No records have been modified.")
        }

    @staticmethod
    def _manual_review_result(doc_id: str, proposals: List[Dict[str, Any]],
                              reasons: List[str],
                              classification: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "document_id": doc_id,
            "status": "requires_manual_review",
            "classification": classification,
            "operations": proposals,
            "reasons": reasons,
            "note": (
                "Automated mapping could not produce fully verified "
                "proposals. Review the reasons and complete mapping "
                "manually via POST /change-sets."),
        }

    # =========================================================================
    # Monitoring / operational reporting
    # =========================================================================
    def get_metrics_report(self, tenant_id: str) -> Dict[str, Any]:
        """Structured operational metrics report for the tenant."""
        base = self.metrics(tenant_id)

        # LLM usage
        usage_entries = self.llm.usage_log()
        llm_usage: Dict[str, Any] = {
            "total_calls": len(usage_entries),
            "by_task": {},
            "by_provider_model": {},
            "entries": [],
        }
        for entry in usage_entries:
            task = entry.get("task", "unknown")
            key = f"{entry.get('provider', 'unknown')}/"
            f"{entry.get('model', 'unknown')}"
            llm_usage["by_task"][task] = \
                llm_usage["by_task"].get(task, 0) + 1
            llm_usage["by_provider_model"][key] = \
                llm_usage["by_provider_model"].get(key, 0) + 1
            llm_usage["entries"].append({
                "task": task,
                "provider": entry.get("provider"),
                "model": entry.get("model"),
                "latency_ms": entry.get("latency_ms"),
                "usage": entry.get("usage", {}),
                "correlation_id": entry.get("correlation_id", ""),
            })
        base["llm_usage"] = llm_usage

        # Execution outcome counts
        cs_list = self.stores.change_sets.list_by_tenant(tenant_id)
        exec_runs = []
        for cs in cs_list:
            exec_runs.extend(
                self.stores.executions.list_by_change_set(cs.id))
        outcome_counts = {"success": 0, "partial_failure": 0, "failure": 0}
        for er in exec_runs:
            if er.status == "completed":
                outcome_counts["success"] += 1
            elif er.status == "partial_failure":
                outcome_counts["partial_failure"] += 1
            else:
                outcome_counts["failure"] += 1
        base["execution_outcomes"] = outcome_counts

        # SLA: approval wait time in hours (submitted_at -> decided_at)
        approval_waits: List[float] = []
        seen_cs = set()
        for cs in cs_list:
            seen_cs.add(cs.id)
            for ap in self.stores.approvals.list_for_change_set(cs.id):
                if ap.decided_at is None or cs.submitted_at is None:
                    continue
                try:
                    submitted = datetime.fromisoformat(cs.submitted_at)
                    decided = datetime.fromisoformat(ap.decided_at)
                    approval_waits.append(
                        (decided - submitted).total_seconds() / 3600)
                except (ValueError, TypeError):
                    continue
        base["sla"] = {
            "approval_wait_hours_avg": (
                round(sum(approval_waits) / len(approval_waits), 3)
                if approval_waits else None),
            "approval_wait_hours_max": (
                max(approval_waits) if approval_waits else None),
            "approvals_decided": len(approval_waits),
        }

        # Audit event count
        base["audit_events"] = self.stores.audit.count()

        return base


    def metrics(self, tenant_id: str) -> Dict[str, Any]:
        docs = self.stores.documents.list_by_tenant(tenant_id)
        runs = self.stores.runs.list_by_tenant(tenant_id)
        cs_list = self.stores.change_sets.list_by_tenant(tenant_id)
        executions = self.stores.executions

        doc_status_counts: Dict[str, int] = {}
        for d in docs:
            doc_status_counts[d.status] = \
                doc_status_counts.get(d.status, 0) + 1

        run_status_counts: Dict[str, int] = {}
        for r in runs:
            run_status_counts[r.status] = \
                run_status_counts.get(r.status, 0) + 1

        cs_status_counts: Dict[str, int] = {}
        for cs in cs_list:
            cs_status_counts[cs.status] = \
                cs_status_counts.get(cs.status, 0) + 1

        exec_run_list = []
        for cs in cs_list:
            exec_run_list.extend(
                executions.list_by_change_set(cs.id))

        exec_status_counts: Dict[str, int] = {}
        for er in exec_run_list:
            exec_status_counts[er.status] = \
                exec_status_counts.get(er.status, 0) + 1

        validation_findings = [
            f for f in self.stores.validation._items.values()
            if f.document_id in {d.id for d in docs}
        ]
        blocking_count = sum(
            1 for f in validation_findings
            if f.severity in ("critical", "error") and not f.resolved
        )

        return {
            "tenant_id": tenant_id,
            "documents": {
                "total": len(docs),
                "by_status": doc_status_counts,
            },
            "processing_runs": {
                "total": len(runs),
                "by_status": run_status_counts,
            },
            "change_sets": {
                "total": len(cs_list),
                "by_status": cs_status_counts,
            },
            "executions": {
                "total": len(exec_run_list),
                "by_status": exec_status_counts,
            },
            "validation": {
                "total_findings": len(validation_findings),
                "blocking": blocking_count,
            },
            "module_registry": {
                "modules": self.stores.module_registry.count(),
            },
            "llm": self.provider_status(),
            "audit_events": self.stores.audit.count(),
        }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _op_diff(op: ProposedOperation) -> Dict[str, Any]:
    from .change_sets import ChangeSetEngine
    return ChangeSetEngine.diff(op)


def _async_run(coro: Any) -> Any:
    """Run an async coroutine synchronously.

    Used because the orchestrator API handlers are synchronous
    (matching the existing web_app.py pattern). In production this
    would be a background worker."""
    import asyncio
    try:
        loop = asyncio.get_running_loop()
        raise RuntimeError(
            "Cannot call _async_run inside a running event loop. "
            "Use async orchestration instead.")
    except RuntimeError:
        pass
    return asyncio.run(coro)


def _sniff_mime(data: bytes, filename: str = "") -> Optional[str]:
    """Best-effort content sniffing. Returns the detected MIME type, or
    None when the bytes are not recognisable by magic-byte heuristics
    (in which case the claimed type is accepted as-is).

    Only used to flag clear mismatches (e.g. ZIP bytes claimed as a
    CSV, PDF bytes claimed as XLSX). It is not a substitute for a real
    AV or media-type inspection service."""
    if data[:4] == b"%PDF":
        return "application/pdf"
    if data[:4] in (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"):
        # ZIP container: could be xlsx or docx; pick by extension
        ext = filename.rsplit(".", 1)[-1].lower() if filename else ""
        if ext == "xlsx" or ext == "xls" or ext == "xlsm":
            return (
                "application/vnd.openxmlformats-officedocument"
                ".spreadsheetml.sheet")
        if ext == "docx" or ext == "doc":
            return (
                "application/vnd.openxmlformats-officedocument"
                ".wordprocessingml.document")
        return "application/zip"
    # CSV heuristic: text that looks like delimited rows
    try:
        text_head = data[:2048].decode("utf-8", errors="strict")
    except UnicodeDecodeError:
        return None
    lines = [ln for ln in text_head.splitlines() if ln.strip()]
    if lines:
        for sep in (",", "\t", ";"):
            if all(sep in ln for ln in lines[:5]):
                if all(len(ln.split(sep)) >= 2 for ln in lines[:5]):
                    return "text/csv"
    return None
