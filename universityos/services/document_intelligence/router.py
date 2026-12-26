"""FastAPI router for the Document Intelligence Engine.

All endpoints are mounted under /api/v1/intelligence/ and require
an authenticated principal (Bearer token). The tenant is derived from
the session, never from the request body.

Error envelope (frozen convention):
    {"error": {"code", "message", "correlation_id", "retryable"}}

The orchestrator is injected at router-creation time so tests can
use a fresh instance per test case.
"""
from __future__ import annotations

import base64
import json
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from .orchestrator import (
    DocumentIntelligenceOrchestrator,
    DocumentIntelligenceError,
)

router = APIRouter(prefix="/api/v1/intelligence", tags=["intelligence"])


class _DIAuthError(Exception):
    """Authenticated-principal failure, rendered with the frozen error envelope."""

    def __init__(self, status: int, code: str, message: str) -> None:
        self.status = status
        self.code = code
        self.message = message


# ---------------------------------------------------------------------------
# Dependency helpers
# ---------------------------------------------------------------------------
def get_orchestrator(request: Request) -> DocumentIntelligenceOrchestrator:
    """The orchestrator is stored on app.state.di_orchestrator by
    web_app.py at startup."""
    orch: Optional[DocumentIntelligenceOrchestrator] = \
        getattr(request.app.state, "di_orchestrator", None)
    if orch is None:
        raise HTTPException(status_code=500,
                            detail="DocumentIntelligence orchestrator not configured")
    return orch


def get_principal(request: Request) -> Dict[str, Any]:
    """Resolve the authenticated principal from the Bearer token.
    Reuses the same session store as the rest of web_app.py."""
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise _DIAuthError(401, "UNAUTHENTICATED", "missing bearer token")
    token = auth.split(" ", 1)[1].strip()
    sessions: Dict[str, Dict[str, Any]] = \
        getattr(request.app.state, "di_sessions", {})
    principal = sessions.get(token)
    if principal is None:
        # Fall back to the global session store (web_app STATE.sessions)
        global_state = getattr(request.app.state, "di_global_state", None)
        if global_state is not None:
            principal = global_state.sessions.get(token)
        if principal is None:
            raise _DIAuthError(401, "UNAUTHENTICATED", "invalid or expired token")
    return principal


def _error(code: str, message: str, status: int = 400,
           retryable: bool = False,
           correlation_id: Optional[str] = None) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"error": {
            "code": code,
            "message": message,
            "correlation_id": correlation_id or str(uuid.uuid4())[:8],
            "retryable": retryable,
        }},
    )


def _handle_auth_error(request: Request, exc: _DIAuthError) -> JSONResponse:
    # Section 17 metrics: unauthorized attempts
    orch = getattr(request.app.state, "di_orchestrator", None)
    if orch is not None:
        try:
            principal = getattr(request.app.state, "di_principal", None) or {}
            tenant_id = principal.get("tenant_id", "unknown")
            actor_id = principal.get("user_id", "unknown")
        except Exception:
            tenant_id = "unknown"
            actor_id = "unknown"
        orch.stores.metrics.record(
            "unauthorized.attempts", 1.0, "count", "security",
            tenant_id, actor_id=actor_id,
            tags={"code": exc.code, "status": str(exc.status)})

    return _error(exc.code, exc.message, exc.status, retryable=False)


def _handle_di_error(exc: DocumentIntelligenceError) -> JSONResponse:
    status_map = {
        "NOT_FOUND": 404,
        "NOT_APPROVED": 409,
        "FORBIDDEN": 403,
        "INVALID_STATUS": 409,
        "EXECUTION_FAILED": 500,
        "EXTRACTION_FAILED": 500,
    }
    status = status_map.get(exc.code, 400)
    return _error(exc.code, str(exc), status, exc.retryable)


# ---------------------------------------------------------------------------
# Document endpoints
# ---------------------------------------------------------------------------
@router.post("/documents")
async def upload_document(
    request: Request,
    file: UploadFile = None,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Upload a document. The file is stored in quarantine; no module
    data is modified. Returns the document ID and initial status.

    The raw bytes are kept in the document's context dict for the
    extraction pipeline. In production this would be an object-storage
    key; here it is in-memory so the E2E test can work without S3."""
    if file is None:
        return _error("VALIDATION_ERROR", "file upload required")

    data = await file.read()
    mime = file.content_type or "application/octet-stream"
    filename = file.filename or "unnamed"

    # Context: optional JSON in the query string or header
    ctx_raw = request.headers.get("X-UOS-Context", "")
    context: Dict[str, Any] = {}
    if ctx_raw:
        try:
            context = json.loads(ctx_raw)
        except json.JSONDecodeError:
            context = {"raw": ctx_raw}

    # Store raw bytes in context so the pipeline can access them
    context["_file_data"] = data

    result = orch.upload_document(
        tenant_id=principal["tenant_id"],
        user_id=principal["user_id"],
        filename=filename,
        data=data,
        mime_type=mime,
        context=context,
    )

    if result.get("duplicate"):
        return {
            "duplicate": True,
            "document": result["document"],
            "no_university_records_modified": True,
            "note": result["note"],
        }

    return {
        "document": result["document"],
        "note": result["note"],
        "no_university_records_modified": True,
    }


@router.get("/documents")
def list_documents(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
    status: Optional[str] = None,
    limit: int = 50,
) -> Any:
    """List the tenant's documents (most recent first), optionally
    filtered by status. The Overview + Document Explorer screens rely on
    this to surface a real list — without it the UI can only fetch by id."""
    docs = orch.list_documents(principal["tenant_id"], status=status, limit=limit)
    return {"items": docs, "total": len(docs), "status": status}


@router.get("/documents/{doc_id}")
def get_document(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    doc = orch.get_document(doc_id, principal["tenant_id"])
    if doc is None:
        return _error("NOT_FOUND", f"document not found: {doc_id}", 404)
    # Strip internal _file_data before returning
    doc_dict = doc.to_dict()
    ctx = dict(doc_dict.get("context") or {})
    ctx.pop("_file_data", None)
    doc_dict["context"] = ctx
    return doc_dict


@router.get("/documents/{doc_id}/status")
def document_status(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.document_status(doc_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/documents/{doc_id}/pages")
def document_pages(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.document_pages(doc_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/documents/{doc_id}/history")
def document_history(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.document_history(doc_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/documents/{doc_id}/evidence")
def document_evidence(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Provenance records for every extracted value in this document."""
    try:
        return orch.get_evidence(doc_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/documents/{doc_id}/validation")
def document_validation(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Validation findings for a document (Section 5: validation read)."""
    try:
        return orch.get_validation_findings(
            doc_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/documents/{doc_id}/evidence-viewer")
def document_evidence_viewer(
    doc_id: str,
    change_set_id: Optional[str] = None,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Evidence viewer payload: original source alongside extracted values,
    the proposed database operations, and the validation findings that touch
    each one. Preserves the source -> value -> operation -> finding chain."""
    try:
        return orch.evidence_viewer(
            doc_id, principal["tenant_id"], change_set_id=change_set_id)
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/documents/{doc_id}/map")
def map_document_endpoint(
    doc_id: str,
    body: Optional[Dict[str, Any]] = None,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """LLM-assisted field mapping. Returns proposed operations only;
    no change set is created. Confirm via POST /change-sets."""
    target_module = (body or {}).get("target_module")
    try:
        return orch.map_document(
            doc_id, principal["tenant_id"], target_module=target_module)
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/documents/{doc_id}/reprocess")
def reprocess_document(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.reprocess_document(
            doc_id, principal["tenant_id"], principal["user_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/documents/{doc_id}/cancel")
def cancel_document(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.cancel_processing(doc_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


# ---------------------------------------------------------------------------
# Processing / intelligence endpoints
# ---------------------------------------------------------------------------
@router.post("/documents/{doc_id}/process")
def start_processing(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.start_processing(
            doc_id, principal["tenant_id"], principal["user_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/documents/{doc_id}/process/sync")
def start_processing_sync(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Synchronous processing path (tests + E2E acceptance).

    Enqueues a job and immediately runs it inline via
    start_processing_sync(). Returns the pipeline result dict.
    """
    try:
        return orch.start_processing_sync(
            doc_id, principal["tenant_id"], principal["user_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/documents/{doc_id}/events")
def processing_events(
    doc_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
    limit: int = 100,
) -> Any:
    try:
        doc = orch.get_document(doc_id, principal["tenant_id"])
        if doc is None:
            return _error("NOT_FOUND", f"document not found: {doc_id}", 404)
        return orch.processing_events(doc_id, limit)
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


# ---------------------------------------------------------------------------
# Change-set endpoints
# ---------------------------------------------------------------------------
@router.post("/change-sets")
def create_change_set(
    body: Dict[str, Any],
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Create a draft change set from a document.

    Body:
        document_id    – the source document
        target_module  – UniversityOS module (e.g. "academic")
        operations     – list of proposed operations:
                          [{target_entity, operation_type, target_id,
                            before_json, after_json, evidence_refs}]
        existing_records – optional dict for duplicate/conflict detection
    """
    doc_id = body.get("document_id")
    target_module = body.get("target_module")
    operations = body.get("operations", [])
    existing_records = body.get("existing_records")

    if not doc_id:
        return _error("VALIDATION_ERROR", "document_id is required")
    if not target_module:
        return _error("VALIDATION_ERROR", "target_module is required")
    if not operations:
        return _error("VALIDATION_ERROR", "operations must be non-empty")

    try:
        return orch.map_and_create_change_set(
            doc_id=doc_id,
            tenant_id=principal["tenant_id"],
            user_id=principal["user_id"],
            capabilities=principal.get("capabilities", []),
            target_module=target_module,
            operations=operations,
            existing_records=existing_records,
        )
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/change-sets")
def list_change_sets(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
    status: Optional[str] = None,
    limit: int = 50,
) -> Any:
    """List the tenant's change sets (most recent first), optionally
    filtered by status. Surfaces the real change-set registry for the
    Configuration Preview / Overview screens."""
    cses = orch.list_change_sets(principal["tenant_id"], status=status, limit=limit)
    return {"items": cses, "total": len(cses), "status": status}


@router.get("/change-sets/{cs_id}")
def get_change_set(
    cs_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.get_change_set(cs_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/change-sets/{cs_id}/diff")
def diff_change_set(
    cs_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.diff_change_set(cs_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.patch("/change-sets/{cs_id}/operations/{op_id}")
def edit_change_set_operation(
    cs_id: str,
    op_id: str,
    body: Dict[str, Any],
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.edit_change_set_operation(
            cs_id, op_id, body, principal["tenant_id"], principal["user_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/change-sets/{cs_id}/revalidate")
def revalidate_change_set(
    cs_id: str,
    body: Optional[Dict[str, Any]] = None,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    existing_records = (body or {}).get("existing_records")
    try:
        return orch.revalidate_change_set(
            cs_id, principal["tenant_id"], principal["user_id"],
            existing_records)
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/change-sets/{cs_id}/submit")
def submit_change_set(
    cs_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.submit_change_set(
            cs_id, principal["tenant_id"], principal["user_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/change-sets/{cs_id}/reject")
def reject_change_set(
    cs_id: str,
    body: Optional[Dict[str, Any]] = None,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    reason = (body or {}).get("reason", "")
    try:
        return orch.reject_change_set(
            cs_id, principal["tenant_id"], principal["user_id"], reason)
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


# ---------------------------------------------------------------------------
# Approval endpoints
# ---------------------------------------------------------------------------
@router.get("/approvals")
def list_approvals(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    return orch.list_pending_approvals(principal["tenant_id"])


@router.get("/approvals/{approval_id}")
def get_approval(
    approval_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.get_approval(approval_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/change-sets/{cs_id}/request-approval")
def request_approval(
    cs_id: str,
    body: Dict[str, Any],
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    approver_id = body.get("approver_id", principal["user_id"])
    approver_role = body.get("approver_role", principal.get("role", "admin"))
    try:
        return orch.request_approval(
            cs_id, principal["tenant_id"],
            approver_id, approver_role,
            submitter_id=principal["user_id"],
        )
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/approvals/{approval_id}/approve")
def approve(
    approval_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.approve(
            approval_id, principal["tenant_id"],
            principal.get("role", "admin"))
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/approvals/{approval_id}/reject")
def reject(
    approval_id: str,
    body: Optional[Dict[str, Any]] = None,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    reason = (body or {}).get("reason", "")
    try:
        return orch.reject_approval(
            approval_id, principal["tenant_id"],
            principal.get("role", "admin"), reason)
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/approvals/{approval_id}/request-changes")
def request_changes(
    approval_id: str,
    body: Optional[Dict[str, Any]] = None,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    notes = (body or {}).get("notes", "")
    try:
        return orch.request_changes_approval(
            approval_id, principal["tenant_id"],
            principal.get("role", "admin"), notes)
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


# ---------------------------------------------------------------------------
# Execution endpoints
# ---------------------------------------------------------------------------
@router.post("/change-sets/{cs_id}/execute")
def execute(
    cs_id: str,
    body: Optional[Dict[str, Any]] = None,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    idempotency_key = (body or {}).get("idempotency_key")
    try:
        return orch.execute_change_set(
            cs_id, principal["tenant_id"],
            principal.get("role", "admin"),
            idempotency_key=idempotency_key,
        )
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/executions/{exec_id}")
def get_execution(
    exec_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.get_execution(exec_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.get("/executions/{exec_id}/results")
def execution_results(
    exec_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.get_execution(exec_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/executions/{exec_id}/reconcile")
def reconcile(
    exec_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.reconcile_execution(exec_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


@router.post("/executions/{exec_id}/compensate")
def compensate(
    exec_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    try:
        return orch.compensate_execution(exec_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)


# ---------------------------------------------------------------------------
# Admin / registry endpoints
# ---------------------------------------------------------------------------
@router.get("/modules")
def list_modules(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    return orch.list_modules()


@router.get("/modules/{module_id}")
def get_module(
    module_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    result = orch.get_module_schema(module_id)
    if result is None:
        return _error("NOT_FOUND", f"module not found: {module_id}", 404)
    return result


@router.post("/modules")
def register_module(
    body: Dict[str, Any],
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Admin-only: register a new module entity.
    Requires 'admin.read' or 'infrastructure.read' capability."""
    caps = set(principal.get("capabilities", []))
    if not caps & {"admin.read", "infrastructure.read"}:
        return _error("FORBIDDEN",
                      "requires admin.read or infrastructure.read",
                      403)
    return orch.register_module(body)


@router.get("/policies")
def list_policies(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    return orch.list_policies()


@router.get("/providers")
def provider_status(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    return orch.provider_status()

@router.post("/modules/{module_id}/test-adapter")
def test_module_adapter(
    module_id: str,
    body: Dict[str, Any] = Body(...),
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Test a module write adapter's connectivity.
    Body: {{"record_id": "some-record-id"}}.
    Returns ok/record or an error."""
    record_id = body.get("record_id", "")
    result = orch.test_module_adapter(module_id, record_id)
    return result


@router.get("/audit")
def audit_log(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
    limit: int = 50,
) -> Any:
    return orch.audit_log(principal["tenant_id"], limit)


@router.get("/metrics")
def metrics(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    return orch.metrics(principal["tenant_id"])


@router.get("/metrics/report")
def metrics_report(
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Full operational metrics report including LLM usage and SLA."""
    return orch.get_metrics_report(principal["tenant_id"])


@router.get("/runs/{run_id}/evidence")
def run_evidence(
    run_id: str,
    principal: Dict[str, Any] = Depends(get_principal),
    orch: DocumentIntelligenceOrchestrator = Depends(get_orchestrator),
) -> Any:
    """Provenance records for a specific processing run."""
    try:
        return orch.get_evidence_by_run(run_id, principal["tenant_id"])
    except DocumentIntelligenceError as exc:
        return _handle_di_error(exc)
