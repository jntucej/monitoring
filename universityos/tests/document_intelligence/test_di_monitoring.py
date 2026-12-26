"""Monitoring / operational reporting tests.

Covers:
- metrics report shape (documents, runs, change-sets, executions,
  validation, LLM usage, SLA, audit events)
- LLM usage log is reflected in the report
- execution outcome counts (success / partial / failure)
- the GET /metrics/report endpoint returns the full report
"""
from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from web_app import app, STATE  # noqa: E402
from document_intelligence.contracts import LLMProviderConfig  # noqa: E402
from document_intelligence.llm import MockProvider  # noqa: E402
from document_intelligence.orchestrator import (  # noqa: E402
    DocumentIntelligenceOrchestrator,
)

TENANT = "dddd-dddd-dddd-dddd-dddddddddddd"


def _orch() -> DocumentIntelligenceOrchestrator:
    return DocumentIntelligenceOrchestrator()


def _csv_upload(orch: DocumentIntelligenceOrchestrator,
                text: str = "name,startDate\nAlice,2027-01-01\n") -> str:
    data = text.encode("utf-8")
    up = orch.upload_document(
        tenant_id=TENANT, user_id="u1", filename="m.csv",
        data=data, mime_type="text/csv",
        context={"_file_data": data},
    )
    return up["document"]["id"]


# ---------------------------------------------------------------------------
# Report shape
# ---------------------------------------------------------------------------
def test_metrics_report_shape():
    orch = _orch()
    doc_id = _csv_upload(orch)
    orch.start_processing_sync(doc_id, TENANT, "u1")

    report = orch.get_metrics_report(TENANT)
    for key in ("documents", "processing_runs", "change_sets", "executions",
                "validation", "llm_usage", "sla", "execution_outcomes",
                "audit_events"):
        assert key in report, f"missing report key: {key}"

    assert report["documents"]["total"] == 1
    assert report["documents"]["by_status"].get("preview_ready") == 1
    assert report["processing_runs"]["total"] == 1
    assert report["processing_runs"]["by_status"]["completed"] == 1
    assert report["change_sets"]["total"] == 0
    assert report["executions"]["total"] == 0
    assert report["execution_outcomes"] == {
        "success": 0, "partial_failure": 0, "failure": 0}
    assert report["sla"]["approvals_decided"] == 0
    assert report["sla"]["approval_wait_hours_avg"] is None
    assert report["llm_usage"]["total_calls"] == 0


def test_metrics_report_reflects_llm_usage_log():
    canned = {
        "document.classify": {
            "document_type": "academic_calendar",
            "candidate_modules": ["academic"],
        },
        "document.map_schema": {"mappings": []},
    }
    orch = _orch()
    cfg = LLMProviderConfig(
        provider_id="mock", name="mock", endpoint_url="",
        api_key_ref="env:UOS_LLM_API_KEY", default_model="mock-1",
        status="configured",
    )
    orch.set_llm_provider(MockProvider(canned), cfg)
    doc_id = _csv_upload(orch)
    orch.start_processing_sync(doc_id, TENANT, "u1")
    orch.map_document(doc_id, TENANT, target_module="academic")

    report = orch.get_metrics_report(TENANT)
    usage = report["llm_usage"]
    # start_processing ran classify_document once, map_document ran
    # map_to_schema once (classify skipped when target_module given)
    assert usage["total_calls"] >= 1
    assert "document.map_schema" in usage["by_task"]
    # Each entry carries provider / model / latency fields
    for entry in usage["entries"]:
        assert entry["provider"] == "mock"
        assert entry["model"] == "mock-1"
        assert "latency_ms" in entry


def test_metrics_report_execution_outcome_counts():
    orch = _orch()
    doc_id = _csv_upload(orch)
    orch.start_processing_sync(doc_id, TENANT, "u1")

    # A successful execution (completed) increments 'success'
    operations = [{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "X",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        },
    }]
    cs = orch.map_and_create_change_set(
        doc_id=doc_id, tenant_id=TENANT, user_id="u1",
        target_module="academic", operations=operations,
    )
    cs_id = cs["change_set"]["id"]
    orch.submit_change_set(cs_id, TENANT, "u1")
    ap = orch.request_approval(
        cs_id, TENANT, approver_id="approver-1",
        approver_role="admin", submitter_id="u1")
    orch.approve(ap["id"], TENANT, "admin")
    orch.execute_change_set(cs_id, TENANT, "admin",
                            idempotency_key="exec-1")

    report = orch.get_metrics_report(TENANT)
    assert report["execution_outcomes"]["success"] == 1
    assert report["execution_outcomes"]["partial_failure"] == 0
    assert report["execution_outcomes"]["failure"] == 0
    assert report["executions"]["by_status"].get("completed") == 1


def test_metrics_report_sla_uses_submitted_and_decided_at():
    orch = _orch()
    doc_id = _csv_upload(orch)
    orch.start_processing_sync(doc_id, TENANT, "u1")

    operations = [{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "S",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        },
    }]
    cs = orch.map_and_create_change_set(
        doc_id=doc_id, tenant_id=TENANT, user_id="u1",
        target_module="academic", operations=operations,
    )
    cs_id = cs["change_set"]["id"]
    orch.submit_change_set(cs_id, TENANT, "u1")
    ap = orch.request_approval(
        cs_id, TENANT, approver_id="approver-1",
        approver_role="admin", submitter_id="u1")
    orch.approve(ap["id"], TENANT, "admin")

    # Back-date submitted_at by 2 hours to make the SLA window measurable
    cs_obj = orch.stores.change_sets.get(cs_id)
    submitted = datetime.fromisoformat(cs_obj.submitted_at)
    cs_obj.submitted_at = (submitted - timedelta(hours=2)).isoformat()
    for ap_obj in orch.stores.approvals.list_for_change_set(cs_id):
        if ap_obj.decided_at:
            decided = datetime.fromisoformat(ap_obj.decided_at)
            ap_obj.decided_at = (decided - timedelta(hours=0)).isoformat()

    report = orch.get_metrics_report(TENANT)
    assert report["sla"]["approvals_decided"] == 1
    # ~2 hours (within rounding tolerance of the back-dated submission)
    assert report["sla"]["approval_wait_hours_avg"] is not None
    assert report["sla"]["approval_wait_hours_avg"] > 0.5


# ---------------------------------------------------------------------------
# API endpoint
# ---------------------------------------------------------------------------
@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app)


def _login(client: TestClient, tenant: str = TENANT) -> str:
    r = client.post(
        "/api/v1/auth/login",
        json={"user_id": "u1", "tenant_id": tenant, "role": "admin"},
    )
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_metrics_report_endpoint_returns_full_report(client):
    STATE.di_orchestrator = DocumentIntelligenceOrchestrator()
    token = _login(client, TENANT)

    r = client.get(
        "/api/v1/intelligence/metrics/report",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    for key in ("documents", "processing_runs", "change_sets", "executions",
                "validation", "llm_usage", "sla", "execution_outcomes",
                "audit_events", "tenant_id"):
        assert key in body, f"missing key: {key}"
    assert body["tenant_id"] == TENANT


def test_light_metrics_endpoint_still_works(client):
    STATE.di_orchestrator = DocumentIntelligenceOrchestrator()
    token = _login(client, TENANT)
    r = client.get(
        "/api/v1/intelligence/metrics",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert "documents" in body
    assert "llm_usage" not in body  # lighter endpoint stays lighter
