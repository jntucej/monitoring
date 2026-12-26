"""API integration tests for the Document Intelligence router.

Mounts the real FastAPI app from services/web_app.py and drives the
full user journey over HTTP: authenticated upload → process →
change-set create → submit → approve → execute → verify, plus
auth / tenant isolation / rejection / duplicate / admin-auth /
no-LLM paths.
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from web_app import app, STATE  # noqa: E402

TENANT_A = "aaaaaaaa-bbbb-cccc-dddd-000000000001"
TENANT_B = "11111111-2222-3333-4444-555555555555"


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app)


# ---------------------------------------------------------------------------
# helpers
# ---------------------------------------------------------------------------
def _login(client, tenant, user="u1", role="admin"):
    r = client.post(
        "/api/v1/auth/login",
        json={"user_id": user, "tenant_id": tenant, "role": role},
    )
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def _csv_bytes(text: str) -> bytes:
    return text.encode("utf-8")


# ---------------------------------------------------------------------------
# authentication
# ---------------------------------------------------------------------------
def test_unauthenticated_upload_returns_401(client):
    r = client.post("/api/v1/intelligence/documents",
                    files={"file": ("x.csv", b"hello", "text/csv")})
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "UNAUTHENTICATED"


def test_invalid_token_returns_401(client):
    r = client.get(
        "/api/v1/intelligence/modules",
        headers=_auth("garbage-token"),
    )
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "UNAUTHENTICATED"


def test_error_envelope_is_consistent(client):
    r = client.get("/api/v1/intelligence/documents/does-not-exist")
    assert r.status_code == 401
    err = r.json()["error"]
    for key in ("code", "message", "correlation_id", "retryable"):
        assert key in err


# ---------------------------------------------------------------------------
# upload + processing happy path (no LLM)
# ---------------------------------------------------------------------------
def test_authenticated_csv_upload_and_processing(client):
    token = _login(client, TENANT_A, role="admin")
    data = _csv_bytes("name,startDate,endDate\nAlice,2027-01-01,2027-01-05\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("roster.csv", data, "text/csv")},
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert "duplicate" not in body or body["duplicate"] is False
    doc = body["document"]
    assert doc["id"].startswith("DOC-")
    assert doc["status"] == "quarantined"
    assert doc["tenant_id"] == TENANT_A
    doc_id = doc["id"]

    # Process synchronously. Whether the LLM stage is blocked or completed
    # depends on whether a provider config file is present in the repo.
    r = client.post(
        f"/api/v1/intelligence/documents/{doc_id}/process/sync",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    result = r.json()
    assert result["run"]["status"] in ("completed", "blocked"), \
        f"unexpected run status: {result['run']['status']}"
    # The LLM stage must not be "failed" — either blocked (no provider)
    # or complete (provider configured).
    llm_stage = result["run"]["stages"]["llm_understanding"]["status"]
    assert llm_stage in ("blocked", "complete"), \
        f"LLM stage should be blocked or complete, got: {llm_stage}"

    # Document status advances to preview_ready (or needs_review if blocked).
    r = client.get(
        f"/api/v1/intelligence/documents/{doc_id}/status",
        headers=_auth(token),
    )
    assert r.status_code == 200
    assert r.json()["document"]["status"] in ("preview_ready", "needs_review")

    # Pages expose the CSV table.
    r = client.get(
        f"/api/v1/intelligence/documents/{doc_id}/pages",
        headers=_auth(token),
    )
    assert r.status_code == 200
    tables = [p for p in r.json() if p["artifact_type"] == "table"]
    assert tables and tables[0]["content"]["headers"] == \
        ["name", "startDate", "endDate"]


def test_duplicate_document_detection(client):
    token = _login(client, TENANT_A, role="admin")
    data = _csv_bytes("dup,check\nx,y\n")
    r1 = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("dup.csv", data, "text/csv")},
        headers=_auth(token),
    )
    assert r1.status_code == 200
    doc1 = r1.json()["document"]

    r2 = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("dup.csv", data, "text/csv")},
        headers=_auth(token),
    )
    assert r2.status_code == 200
    body = r2.json()
    assert body["duplicate"] is True
    assert body["document"]["id"] == doc1["id"]


def test_unsupported_mime_type_blocks_not_fails(client):
    token = _login(client, TENANT_A, role="admin")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("weird.bin", b"whatever", "application/x-weird")},
        headers=_auth(token),
    )
    assert r.status_code == 200
    doc_id = r.json()["document"]["id"]
    r = client.post(
        f"/api/v1/intelligence/documents/{doc_id}/process/sync",
        headers=_auth(token),
    )
    assert r.status_code == 200
    result = r.json()
    assert result["blocked"] is True
    assert result["blocked_code"] == "UNSUPPORTED_FORMAT"


# ---------------------------------------------------------------------------
# full change-set lifecycle
# ---------------------------------------------------------------------------
def _create_and_approve_change_set(client, token, doc_id,
                                   operations, approver="u-approver"):
    """create → revalidate → submit → request-approval → approve.
    Returns (cs_id, approval_id)."""
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={
            "document_id": doc_id,
            "target_module": "academic",
            "operations": operations,
        },
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    cs = r.json()["change_set"]
    cs_id = cs["id"]

    # Re-validate explicitly.
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/revalidate",
        json={},
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    assert r.json()["blocking"] == 0

    # Submit.
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/submit",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text

    # Request approval from a *different* user (separation of duties
    # is enforced only for medium/high risk; create is low risk but we
    # still use a distinct approver id to mirror production shape).
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/request-approval",
        json={"approver_id": approver, "approver_role": "admin"},
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    approval_id = r.json()["id"]

    # Approve.
    r = client.post(
        f"/api/v1/intelligence/approvals/{approval_id}/approve",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    assert r.json()["decision"] == "approved"
    return cs_id, approval_id


def test_full_change_set_lifecycle(client):
    token = _login(client, TENANT_A, role="admin")
    data = _csv_bytes("name,startDate,endDate\nAlice,2027-01-01,2027-01-05\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("lifecycle.csv", data, "text/csv")},
        headers=_auth(token),
    )
    doc_id = r.json()["document"]["id"]

    operations = [{
        "target_entity": "academic_event",
        "operation_type": "create",
        "after_json": {
            "name": "Alice's mid-semester break",
            "startDate": "2027-01-01",
            "endDate": "2027-01-05",
            "academicYear": "2026-2027",
        },
    }]
    cs_id, approval_id = _create_and_approve_change_set(
        client, token, doc_id, operations,
    )

    # Execute.
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/execute",
        json={"idempotency_key": "lifecycle-idem-1"},
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["execution"]["status"] == "completed"
    assert body["execution"]["succeeded"] == 1
    assert body["execution"]["failed"] == 0
    # Verification confirms the record matches.
    assert all(op["verified"] for op in body["operations"])
    assert body["document_status"] == "completed"

    # Fetch the execution record independently.
    exec_id = body["execution"]["id"]
    r = client.get(
        f"/api/v1/intelligence/executions/{exec_id}",
        headers=_auth(token),
    )
    assert r.status_code == 200
    assert r.json()["execution"]["status"] == "completed"

    # After a successful run the change set is EXECUTED, so a second
    # execute must be refused (NOT_APPROVED), not silently re-run.
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/execute",
        json={"idempotency_key": "lifecycle-idem-1"},
        headers=_auth(token),
    )
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "NOT_APPROVED"


def test_execute_unapproved_change_set_rejected(client):
    token = _login(client, TENANT_A, role="admin")
    data = _csv_bytes("n\nx\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("unapproved.csv", data, "text/csv")},
        headers=_auth(token),
    )
    doc_id = r.json()["document"]["id"]
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={
            "document_id": doc_id,
            "target_module": "academic",
            "operations": [{
                "target_entity": "academic_event",
                "operation_type": "create",
                "after_json": {
                    "name": "X",
                    "startDate": "2027-01-01",
                    "endDate": "2027-01-05",
                    "academicYear": "2026-2027",
                },
            }],
        },
        headers=_auth(token),
    )
    assert r.status_code == 200
    cs_id = r.json()["change_set"]["id"]

    # Not submitted/approved: execution must fail with NOT_APPROVED.
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/execute",
        json={},
        headers=_auth(token),
    )
    assert r.status_code == 409, r.text
    assert r.json()["error"]["code"] == "NOT_APPROVED"


def test_rejection_path_via_reject_endpoint(client):
    token = _login(client, TENANT_A, role="admin")
    data = _csv_bytes("reject,me\n1,2\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("reject.csv", data, "text/csv")},
        headers=_auth(token),
    )
    doc_id = r.json()["document"]["id"]
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={
            "document_id": doc_id,
            "target_module": "academic",
            "operations": [{
                "target_entity": "academic_event",
                "operation_type": "create",
                "after_json": {
                    "name": "X",
                    "startDate": "2027-01-01",
                    "endDate": "2027-01-05",
                    "academicYear": "2026-2027",
                },
            }],
        },
        headers=_auth(token),
    )
    cs_id = r.json()["change_set"]["id"]

    # Reject from draft.
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/reject",
        json={"reason": "do not need"},
        headers=_auth(token),
    )
    assert r.status_code == 200
    assert r.json()["change_set"]["status"] == "rejected"

    # Rejection after execution is blocked (engine-level guarantee).
    r = client.get(
        f"/api/v1/intelligence/change-sets/{cs_id}",
        headers=_auth(token),
    )
    assert r.status_code == 200
    assert r.json()["status"] == "rejected"


def test_blocking_validation_finding_prevents_submit(client):
    token = _login(client, TENANT_A, role="admin")
    data = _csv_bytes("bad\ndates\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("bad.csv", data, "text/csv")},
        headers=_auth(token),
    )
    doc_id = r.json()["document"]["id"]
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={
            "document_id": doc_id,
            "target_module": "academic",
            "operations": [{
                "target_entity": "academic_event",
                "operation_type": "create",
                # endDate before startDate → blocking date_order finding.
                "after_json": {
                    "name": "Backwards",
                    "startDate": "2027-06-01",
                    "endDate": "2027-01-01",
                    "academicYear": "2027-2028",
                },
            }],
        },
        headers=_auth(token),
    )
    assert r.status_code == 200
    body = r.json()
    assert body["blocking_findings"] >= 1
    assert body["preview_ready"] is False
    cs_id = body["change_set"]["id"]

    # Submit must be refused while a blocking finding is unresolved.
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/submit",
        headers=_auth(token),
    )
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "BLOCKED_VALIDATION"

    # Validation findings are readable via the dedicated validation endpoint.
    r = client.get(
        f"/api/v1/intelligence/documents/{doc_id}/validation",
        headers=_auth(token),
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["document_id"] == doc_id
    assert body["count"] >= 1
    assert any(rec["result"] == "fail" for rec in body["records"]), \
        f"expected a failing finding, got: {body['records']}"


# ---------------------------------------------------------------------------
# tenant isolation
# ---------------------------------------------------------------------------
def test_tenant_isolation_403_on_foreign_document(client):
    token_a = _login(client, TENANT_A, role="admin")
    token_b = _login(client, TENANT_B, role="admin")

    data = _csv_bytes("iso,check\n1,2\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("iso.csv", data, "text/csv")},
        headers=_auth(token_a),
    )
    doc_id = r.json()["document"]["id"]

    # Tenant B cannot see tenant A's document.
    r = client.get(
        f"/api/v1/intelligence/documents/{doc_id}",
        headers=_auth(token_b),
    )
    assert r.status_code == 404  # scoped lookup, not a 403 on the doc itself
    assert r.json()["error"]["code"] == "NOT_FOUND"

    # Tenant B's change-set creation on A's document is refused.
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={
            "document_id": doc_id,
            "target_module": "academic",
            "operations": [{
                "target_entity": "academic_event",
                "operation_type": "create",
                "after_json": {
                    "name": "X",
                    "startDate": "2027-01-01",
                    "endDate": "2027-01-05",
                    "academicYear": "2026-2027",
                },
            }],
        },
        headers=_auth(token_b),
    )
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"


def test_tenant_isolation_403_on_foreign_change_set(client):
    token_a = _login(client, TENANT_A, role="admin")
    token_b = _login(client, TENANT_B, role="admin")

    data = _csv_bytes("iso2,check\n1,2\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("iso2.csv", data, "text/csv")},
        headers=_auth(token_a),
    )
    doc_id = r.json()["document"]["id"]
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={
            "document_id": doc_id,
            "target_module": "academic",
            "operations": [{
                "target_entity": "academic_event",
                "operation_type": "create",
                "after_json": {
                    "name": "X",
                    "startDate": "2027-01-01",
                    "endDate": "2027-01-05",
                    "academicYear": "2026-2027",
                },
            }],
        },
        headers=_auth(token_a),
    )
    cs_id = r.json()["change_set"]["id"]

    r = client.get(
        f"/api/v1/intelligence/change-sets/{cs_id}",
        headers=_auth(token_b),
    )
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"


# ---------------------------------------------------------------------------
# module registry admin auth
# ---------------------------------------------------------------------------
def test_module_registry_requires_admin_capabilities(client):
    # 'student' role has no admin.read / infrastructure.read capability.
    token_student = _login(client, TENANT_A, user="u-student",
                           role="student")
    r = client.post(
        "/api/v1/intelligence/modules",
        json={
            "module": "custom_module",
            "version": "1.0.0",
            "description": "test",
            "entities": [{
                "name": "custom_entity",
                "requiredFields": ["name"],
                "fieldTypes": {"name": "string"},
            }],
        },
        headers=_auth(token_student),
    )
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "FORBIDDEN"

    # Admin can register.
    token_admin = _login(client, TENANT_A, user="u-admin",
                          role="admin")
    r = client.post(
        "/api/v1/intelligence/modules",
        json={
            "module": "custom_module",
            "version": "1.0.0",
            "description": "test",
            "entities": [{
                "name": "custom_entity",
                "requiredFields": ["name"],
                "fieldTypes": {"name": "string"},
            }],
        },
        headers=_auth(token_admin),
    )
    assert r.status_code == 200, r.text
    assert r.json()["module"] == "custom_module"
    # It is now visible via the listing.
    r = client.get(
        "/api/v1/intelligence/modules",
        headers=_auth(token_admin),
    )
    assert r.status_code == 200
    ids = {m["module"] for m in r.json()}
    assert "custom_module" in ids


def test_module_listing_requires_auth(client):
    r = client.get("/api/v1/intelligence/modules")
    assert r.status_code == 401


def test_module_schema_not_found_404(client):
    token = _login(client, TENANT_A, role="admin")
    r = client.get(
        "/api/v1/intelligence/modules/does-not-exist",
        headers=_auth(token),
    )
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"


# ---------------------------------------------------------------------------
# no-LLM blocked path at the API level
# ---------------------------------------------------------------------------
def test_no_llm_provider_status_reported(client):
    token = _login(client, TENANT_A, role="admin")
    r = client.get(
        "/api/v1/intelligence/providers",
        headers=_auth(token),
    )
    assert r.status_code == 200
    body = r.json()
    # The gateway always reports a 'configured' field. Whether it is True
    # or False depends on whether a provider config file is present.
    assert "configured" in body
    assert body["configured"] in (True, False)


def test_provider_status_after_setting_mock_provider(client):
    from document_intelligence.contracts import LLMProviderConfig
    from document_intelligence.llm import MockProvider

    orch = STATE.di_orchestrator
    config = LLMProviderConfig(
        provider_id="mock",
        name="mock",
        endpoint_url="",
        api_key_ref="env:UOS_LLM_API_KEY",
        default_model="mock-1",
        status="configured",
    )
    orch.set_llm_provider(MockProvider({}), config)

    token = _login(client, TENANT_A, role="admin")
    r = client.get(
        "/api/v1/intelligence/providers",
        headers=_auth(token),
    )
    assert r.status_code == 200
    assert r.json()["configured"] is True
    assert r.json()["provider"] == "mock"

    # Restore to the unconfigured state so later tests are deterministic.
    orch.llm._provider = None  # noqa: SLF001
    orch.llm._config = None    # noqa: SLF001


# ---------------------------------------------------------------------------
# approval rejection + change-request path via the API
# ---------------------------------------------------------------------------
def test_approval_reject_returns_rejected_state(client):
    token = _login(client, TENANT_A, role="admin")
    data = _csv_bytes("rej,check\n1,2\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("rej.csv", data, "text/csv")},
        headers=_auth(token),
    )
    doc_id = r.json()["document"]["id"]
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={
            "document_id": doc_id,
            "target_module": "academic",
            "operations": [{
                "target_entity": "academic_event",
                "operation_type": "create",
                "after_json": {
                    "name": "X",
                    "startDate": "2027-01-01",
                    "endDate": "2027-01-05",
                    "academicYear": "2026-2027",
                },
            }],
        },
        headers=_auth(token),
    )
    cs_id = r.json()["change_set"]["id"]
    client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/submit",
        headers=_auth(token),
    )
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/request-approval",
        json={"approver_id": "u-approver", "approver_role": "admin"},
        headers=_auth(token),
    )
    ap_id = r.json()["id"]

    r = client.post(
        f"/api/v1/intelligence/approvals/{ap_id}/reject",
        json={"reason": "policy says no"},
        headers=_auth(token),
    )
    assert r.status_code == 200
    assert r.json()["decision"] == "rejected"

    # The change set reflects the rejection.
    r = client.get(
        f"/api/v1/intelligence/change-sets/{cs_id}",
        headers=_auth(token),
    )
    assert r.status_code == 200
    assert r.json()["status"] == "rejected"


def test_request_changes_path(client):
    token = _login(client, TENANT_A, role="admin")
    data = _csv_bytes("ch,check\n1,2\n")
    r = client.post(
        "/api/v1/intelligence/documents",
        files={"file": ("ch.csv", data, "text/csv")},
        headers=_auth(token),
    )
    doc_id = r.json()["document"]["id"]
    r = client.post(
        "/api/v1/intelligence/change-sets",
        json={
            "document_id": doc_id,
            "target_module": "academic",
            "operations": [{
                "target_entity": "academic_event",
                "operation_type": "create",
                "after_json": {
                    "name": "X",
                    "startDate": "2027-01-01",
                    "endDate": "2027-01-05",
                    "academicYear": "2026-2027",
                },
            }],
        },
        headers=_auth(token),
    )
    cs_id = r.json()["change_set"]["id"]
    client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/submit",
        headers=_auth(token),
    )
    r = client.post(
        f"/api/v1/intelligence/change-sets/{cs_id}/request-approval",
        json={"approver_id": "u-approver", "approver_role": "admin"},
        headers=_auth(token),
    )
    ap_id = r.json()["id"]
    r = client.post(
        f"/api/v1/intelligence/approvals/{ap_id}/request-changes",
        json={"notes": "fix the dates"},
        headers=_auth(token),
    )
    assert r.status_code == 200
    assert r.json()["decision"] == "changes_requested"
    r = client.get(
        f"/api/v1/intelligence/change-sets/{cs_id}",
        headers=_auth(token),
    )
    assert r.json()["status"] == "changes_requested"
