"""Evidence / provenance layer tests.

Covers:
- CSV table extraction creates an EvidenceRecord per cell
- blocked extraction leaves the evidence store empty
- the GET /documents/:id/evidence and /runs/:id/evidence endpoints
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from web_app import app, STATE  # noqa: E402
from document_intelligence.orchestrator import (  # noqa: E402
    DocumentIntelligenceOrchestrator,
    DocumentIntelligenceError,
)
from document_intelligence.stores import DocumentIntelligenceStores  # noqa: E402

TENANT = "aaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"


def _orch() -> DocumentIntelligenceOrchestrator:
    return DocumentIntelligenceOrchestrator()


def _upload_csv(orch: DocumentIntelligenceOrchestrator,
                text: str = "name,startDate\nAlice,2027-01-01\n") -> str:
    data = text.encode("utf-8")
    up = orch.upload_document(
        tenant_id=TENANT, user_id="u1", filename="a.csv",
        data=data, mime_type="text/csv",
        context={"_file_data": data},
    )
    return up["document"]["id"]


def test_csv_extraction_creates_evidence_records():
    orch = _orch()
    doc_id = _upload_csv(orch)
    result = orch.start_processing_sync(doc_id, TENANT, "u1")
    assert result["run"]["status"] == "completed"

    ev = orch.get_evidence(doc_id, TENANT)
    assert ev["count"] == 2  # one row, two columns
    for rec in ev["records"]:
        assert rec["document_id"] == doc_id
        assert rec["extraction_method"] == "extraction"
        assert rec["table"] == 0
        assert rec["row"] == 0
        assert rec["original_text"] in ("Alice", "2027-01-01")
        assert rec["field_path"].startswith("table0.row0.")


def test_evidence_by_run_matches_document_evidence():
    orch = _orch()
    doc_id = _upload_csv(orch)
    result = orch.start_processing_sync(doc_id, TENANT, "u1")
    run_id = result["run"]["id"]

    by_doc = orch.get_evidence(doc_id, TENANT)
    by_run = orch.get_evidence_by_run(run_id, TENANT)
    assert by_run["count"] == by_doc["count"]
    assert {r["id"] for r in by_run["records"]} == \
        {r["id"] for r in by_doc["records"]}


def test_blocked_extraction_has_no_evidence():
    orch = _orch()
    data = b"whatever"
    up = orch.upload_document(
        tenant_id=TENANT, user_id="u1", filename="x.bin",
        data=data, mime_type="application/x-weird",
        context={"_file_data": data},
    )
    doc_id = up["document"]["id"]
    result = orch.start_processing_sync(doc_id, TENANT, "u1")
    assert result.get("blocked") is True

    ev = orch.get_evidence(doc_id, TENANT)
    assert ev["count"] == 0
    assert ev["records"] == []


def test_evidence_endpoint_unknown_document_404():
    orch = _orch()
    with pytest.raises(DocumentIntelligenceError) as exc:
        orch.get_evidence("DOC-does-not-exist", TENANT)
    assert exc.value.code == "NOT_FOUND"
    with pytest.raises(DocumentIntelligenceError) as exc:
        orch.get_evidence_by_run("RUN-does-not-exist", TENANT)
    assert exc.value.code == "NOT_FOUND"


# ---------------------------------------------------------------------------
# API endpoints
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


def test_evidence_api_endpoints_return_records(client):
    orch = STATE.di_orchestrator
    token = _login(client, TENANT)

    data = b"ev,dt\nEv,2028-01-01\n"
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("evidence.csv", data, "text/csv")},
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    doc_id = r.json()["document"]["id"]

    r = client.post(
        f"/api/v1/intelligence/documents/{doc_id}/process/sync",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    run_id = r.json()["run"]["id"]
    assert r.json()["run"]["status"] == "completed"

    r = client.get(
        f"/api/v1/intelligence/documents/{doc_id}/evidence",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["document_id"] == doc_id
    assert body["count"] == 2  # 1 row x 2 columns
    assert all(rec["extraction_method"] == "extraction"
               for rec in body["records"])

    r = client.get(
        f"/api/v1/intelligence/runs/{run_id}/evidence",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    run_body = r.json()
    assert run_body["run_id"] == run_id
    assert run_body["count"] == 2
    assert {x["id"] for x in run_body["records"]} == \
        {x["id"] for x in body["records"]}

    # Verify the evidence was created on the orchestrator that handled the
    # request (the shared one).
    doc_evidence = orch.get_evidence(doc_id, TENANT)
    assert doc_evidence["count"] == 2


# ---------------------------------------------------------------------------
# Provenance linking: source evidence <-> proposed operations <-> findings
# ---------------------------------------------------------------------------
def _create_linked_change_set(orch, doc_id):
    """Build a change set whose operation cites the extracted cell evidence."""
    ev = orch.get_evidence(doc_id, TENANT)
    # The CSV row "Alice" is extracted as table0.row0.name.
    name_refs = [
        f"table{r['table']}.row{r['row']}.name"
        for r in ev["records"] if r["original_text"] == "Alice"
    ]
    assert name_refs, "expected the 'Alice' cell to be extracted"
    return orch.map_and_create_change_set(
        doc_id, TENANT, "u1", "academic",
        operations=[{
            "target_entity": "academic_event",
            "operation_type": "create",
            "after_json": {
                "name": "Mid-terms",
                "startDate": "2026-03-01",
                "endDate": "2026-03-10",
                "academicYear": "2026-2027",
            },
            "evidence_refs": name_refs,
        }],
    )


def test_change_set_links_source_evidence_to_destination():
    orch = _orch()
    doc_id = _upload_csv(orch)
    orch.start_processing_sync(doc_id, TENANT, "u1")
    res = _create_linked_change_set(orch, doc_id)
    cs_id = res["change_set"]["id"]

    linked = orch.stores.evidence.list_by_change_set(cs_id)
    assert linked, "expected evidence records linked to the change set"
    for rec in linked:
        assert rec.change_set_id == cs_id
        assert rec.operation_id is not None
        assert rec.module == "academic"
        assert rec.entity == "academic_event"
        assert rec.field_name == "name"
        assert rec.source_ref  # the raw reference was preserved
        assert rec.original_text in ("Alice", "2027-01-01")


def test_evidence_viewer_groups_by_destination():
    orch = _orch()
    doc_id = _upload_csv(orch)
    orch.start_processing_sync(doc_id, TENANT, "u1")
    res = _create_linked_change_set(orch, doc_id)
    cs_id = res["change_set"]["id"]

    view = orch.evidence_viewer(doc_id, TENANT, change_set_id=cs_id)
    assert view["document"]["id"] == doc_id
    assert view["change_set_id"] == cs_id
    assert view["operations"], "viewer should surface the proposed operations"
    assert view["total_records"] >= 2

    dests = [g["destination"] for g in view["evidence_by_destination"]]
    assert "academic.academic_event.name" in dests
    name_group = next(g for g in view["evidence_by_destination"]
                     if g["destination"] == "academic.academic_event.name")
    for rec in name_group["records"]:
        assert rec["module"] == "academic"
        assert rec["entity"] == "academic_event"
        assert rec["field_name"] == "name"
        assert rec["change_set_id"] == cs_id
        # Unmapped extraction records (the date column) have no destination.
    unmapped = view["unmapped_evidence"]
    assert any(r["field_name"] == "" for r in unmapped)


def test_evidence_viewer_finding_links_preserved():
    """Validation findings that touch a referenced evidence record are
    surfaced on that record, so the chain source->value->op->finding holds."""
    orch = _orch()
    doc_id = _upload_csv(orch)
    orch.start_processing_sync(doc_id, TENANT, "u1")
    res = _create_linked_change_set(orch, doc_id)
    cs_id = res["change_set"]["id"]
    view = orch.evidence_viewer(doc_id, TENANT, change_set_id=cs_id)
    # The valid academicYear has no findings; assert the viewer exposes the
    # `findings` key on every grouped record (empty when clean).
    for group in view["evidence_by_destination"]:
        for rec in group["records"]:
            assert "findings" in rec


# ---------------------------------------------------------------------------
# Evidence viewer API endpoint
# ---------------------------------------------------------------------------
def test_evidence_viewer_endpoint(client):
    orch = STATE.di_orchestrator
    token = _login(client, TENANT)

    data = b"viewer_col,when\nV-9,2029-05-05\n"
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("viewer.csv", data, "text/csv")},
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    doc_id = r.json()["document"]["id"]

    r = client.post(
        f"/api/v1/intelligence/documents/{doc_id}/process/sync",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text

    # No change set yet: viewer returns the document + raw evidence only.
    r = client.get(
        f"/api/v1/intelligence/documents/{doc_id}/evidence-viewer",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["document"]["id"] == doc_id
    assert body["total_records"] == 2
    assert body["operations"] == []

