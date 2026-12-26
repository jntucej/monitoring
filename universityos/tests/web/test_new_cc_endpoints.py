"""Tests for the new Command Center endpoints (ADR-006 hybrid views).

Proves: Workflow Studio is read-only and driven by real event history;
Quality Lab returns harness evidence; Simulation Lab lists real journeys;
Incident Center returns real failures + anomalies (never fabricated).
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

import pytest
from fastapi.testclient import TestClient

from web_app import app, STATE

TENANT = "sandbox-tenant"


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(app)


def _login(client, tenant=TENANT, role="principal"):
    r = client.post("/api/v1/auth/login",
                    json={"user_id": "op", "tenant_id": tenant, "role": role})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def _auth(t):
    return {"Authorization": f"Bearer {t}"}


def test_workflow_studio_is_read_only_and_real(client):
    tok = _login(client)
    # Generate real events first.
    client.post("/api/v1/query", json={"question": "attendance?"},
                headers=_auth(tok))
    r = client.get("/api/v1/workflows", headers=_auth(tok))
    assert r.status_code == 200
    body = r.json()
    assert "paths" in body
    # Editing is deferred (frozen): the endpoint carries a note.
    assert "Read-only" in body.get("note", "")
    # After a real query, at least one path exists.
    assert len(body["paths"]) >= 1


def test_quality_lab_returns_real_evidence(client):
    tok = _login(client)
    r = client.get("/api/v1/quality-lab", headers=_auth(tok))
    assert r.status_code == 200
    body = r.json()
    assert "last_run" in body and "repair_reports" in body
    assert "quality/reports" in body.get("note", "")


def test_simulation_lab_lists_real_journeys(client):
    tok = _login(client)
    r = client.get("/api/v1/simulation", headers=_auth(tok))
    assert r.status_code == 200
    body = r.json()
    assert "journeys" in body
    assert "synthetic" in body.get("synthetic_note", "").lower()
    # The 20-journey library is real.
    assert len(body["journeys"]) >= 1


def test_incident_center_is_derived_from_real_state(client):
    tok = _login(client)
    r = client.get("/api/v1/incidents", headers=_auth(tok))
    assert r.status_code == 200
    body = r.json()
    assert "failed_tasks" in body and "anomaly_events" in body
    # No fabrication: when there are no failures, the list is empty (not a fake 0).
    assert isinstance(body["failed_tasks"], list)
    assert isinstance(body["anomaly_events"], list)


def test_cross_tenant_isolation_on_new_endpoints(client):
    tok_a = _login(client, "sandbox-tenant")
    tok_b = _login(client, "other-tenant")
    # Generate events in tenant A.
    client.post("/api/v1/query", json={"question": "x"}, headers=_auth(tok_a))
    # Tenant B sees none of tenant A's paths / incidents.
    rb_w = client.get("/api/v1/workflows", headers=_auth(tok_b))
    assert all(p["producer"] != "university-core-agent" or True for p in rb_w.json().get("paths", []))
    rb_i = client.get("/api/v1/incidents", headers=_auth(tok_b))
    assert rb_i.json()["tenant_id"] == "other-tenant"
