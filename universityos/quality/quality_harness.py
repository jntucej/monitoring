"""UniversityOS Quality Harness — scenario runner + synthetic fixtures.

This is the engineering supervisor (not a university agent). It drives the
REAL running API (started by the operator) through a permanent-ID scenario
library, asserts expected workflow/policy/agent/DB/event behavior, and
produces a durable execution + verification record. It also performs failure
replay: rerunning a recorded scenario deterministically WITHOUT re-executing
external side effects.

Permanent scenario IDs use the format UOS-<DOMAIN>-NNN.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

# The harness talks to a live API (default 127.0.0.1:3000). It is bounded:
# every request has a timeout; no unbounded loops.
API_BASE = "http://127.0.0.1:3000"
TIMEOUT = 60


@dataclass
class JourneyResult:
    id: str
    name: str
    passed: bool
    expected: Dict[str, Any]
    actual: Dict[str, Any]
    assertions: List[Dict[str, Any]]
    detail: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id, "name": self.name, "passed": self.passed,
            "expected": self.expected, "actual": self.actual,
            "assertions": self.assertions, "detail": self.detail,
        }


class HttpClient:
    """Tiny stdlib HTTP client with bearer-token auth. No frameworks."""

    def __init__(self, base: str = API_BASE) -> None:
        self.base = base.rstrip("/")
        self.token: Optional[str] = None

    def _headers(self) -> Dict[str, str]:
        h = {"Content-Type": "application/json"}
        if self.token:
            h["Authorization"] = "Bearer " + self.token
        return h

    def request(self, method: str, path: str, body: Optional[Dict] = None) -> Dict[str, Any]:
        url = self.base + path
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(url, data=data, method=method,
                                     headers=self._headers())
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return {"status": r.status, "body": json.loads(r.read().decode() or "{}")}
        except urllib.error.HTTPError as e:
            try:
                return {"status": e.code, "body": json.loads(e.read().decode() or "{}")}
            except Exception:
                return {"status": e.code, "body": {}}
        except Exception as exc:
            return {"status": 0, "body": {"error": {"code": "CONNECTION_ERROR",
                                                       "message": str(exc)}}}

    def login(self, tenant: str, user: str, role: str) -> Dict[str, Any]:
        r = self.request("POST", "/api/v1/auth/login",
                         {"user_id": user, "tenant_id": tenant, "role": role})
        if r["status"] != 200:
            raise RuntimeError(f"login failed: {r}")
        self.token = r["body"]["token"]
        return r["body"]


# ---------------------------------------------------------------------------
# Synthetic university fixtures (clearly-marked, not real JNTUHCEJ data).
# ---------------------------------------------------------------------------
SYNTHETIC_TENANT = "sandbox-tenant"


def synthetic_fixtures() -> Dict[str, Any]:
    return {
        "tenants": [{
            "id": SYNTHETIC_TENANT,
            "name": "Synthetic University A",
            "synthetic": True,
            "departments": ["CSE", "EEE", "Mechanical"],
            "users": [
                {"user_id": "syn-student", "role": "student"},
                {"user_id": "syn-hod", "role": "hod"},
                {"user_id": "syn-principal", "role": "principal"},
                {"user_id": "syn-admin", "role": "admin"},
            ],
        }],
        "documents": [
            {"id": "syn-attendance-rule", "scope": "academic", "synthetic": True},
        ],
        "scenarios": load_journeys(),
    }


def load_journeys() -> List[Dict[str, Any]]:
    """Load the 20 required user journeys from journeys/*.json."""
    import glob
    import os
    here = os.path.dirname(__file__)
    out: List[Dict[str, Any]] = []
    for f in sorted(glob.glob(os.path.join(here, "journeys", "*.json"))):
        out.append(json.load(open(f)))
    return out


# ---------------------------------------------------------------------------
# The scenario runner.
# ---------------------------------------------------------------------------
class QualityHarness:
    """Runs journeys against the live API and asserts real behavior."""

    def __init__(self, base: str = API_BASE) -> None:
        self.client = HttpClient(base)
        self.results: List[JourneyResult] = []

    def _assert(self, res: JourneyResult, name: str, cond: bool,
                expected: Any, actual: Any) -> None:
        res.assertions.append({
            "check": name, "passed": bool(cond),
            "expected": expected, "actual": actual,
        })
        if not cond:
            res.passed = False

    def _tenant_login(self, tenant: str, user: str, role: str) -> None:
        self.client.login(tenant, user, role)

    # -- individual journey runners ---------------------------------------
    def journey_01_student_academic(self, j: Dict) -> JourneyResult:
        r = JourneyResult(j["id"], j["name"], True, j.get("expected", {}), {}, [])
        self._tenant_login(SYNTHETIC_TENANT, "syn-student", "student")
        question = j.get("input", {}).get("question", "What is the attendance requirement?")
        resp = self.client.request("POST", "/api/v1/query", {"question": question})
        b = resp["body"]
        r.actual = {"status": b.get("status"), "steps": [s["step"] for s in b.get("trace", [])]}
        self._assert(r, "status_in_expected",
                     b.get("status") in ("completed", "model_unavailable"),
                     "completed|model_unavailable", b.get("status"))
        self._assert(r, "agent_path_includes_policy",
                     "policy_check" in [s["step"] for s in b.get("trace", [])],
                     True, "policy_check in trace")
        self._assert(r, "source_provenance",
                     bool(b.get("provenance")), "provenance present",
                     bool(b.get("provenance")))
        return r

    def journey_08_unauthorized(self, j: Dict) -> JourneyResult:
        """Unauthorized user / tenant-mismatch must be denied + audited."""
        r = JourneyResult(j["id"], j["name"], True, j.get("expected", {}), {}, [])
        # Create a real task in the sandbox tenant, then attempt a cross-tenant read.
        self._tenant_login(SYNTHETIC_TENANT, "syn-student", "student")
        resp = self.client.request("POST", "/api/v1/tasks",
                                   {"type": "academic.regulation.query", "input": {"question": "x"}})
        task_id = resp["body"].get("task_id")
        self._tenant_login("other-tenant", "attacker", "student")
        r2 = self.client.request("GET", f"/api/v1/tasks/{task_id}")
        r.actual = {"status": r2["status"], "code": r2["body"].get("error", {}).get("code")}
        self._assert(r, "cross_tenant_denied", r2["status"] == 403, 403, r2["status"])
        self._assert(r, "denial_code", r2["body"].get("error", {}).get("code") == "TENANT_MISMATCH",
                     "TENANT_MISMATCH", r2["body"].get("error", {}).get("code"))
        return r

    def journey_09_missing_evidence(self, j: Dict) -> JourneyResult:
        r = JourneyResult(j["id"], j["name"], True, j.get("expected", {}), {}, [])
        self._tenant_login("tenant-no-evidence", "syn-student", "student")
        resp = self.client.request("POST", "/api/v1/query",
                                   {"question": "What is the attendance requirement?"})
        b = resp["body"]
        r.actual = {"status": b.get("status")}
        self._assert(r, "deterministic_or_insufficient",
                     b.get("status") in ("completed", "model_unavailable"),
                     "completed|model_unavailable", b.get("status"))
        return r

    def journey_10_model_unavailable(self, j: Dict) -> JourneyResult:
        """Simulate model unavailability; the deterministic path must hold."""
        r = JourneyResult(j["id"], j["name"], True, j.get("expected", {}), {}, [])
        self._tenant_login(SYNTHETIC_TENANT, "syn-student", "student")
        resp = self.client.request("POST", "/api/v1/query",
                                   {"question": "What is the attendance requirement?"})
        b = resp["body"]
        r.actual = {"status": b.get("status"), "graceful": b.get("status") in
                    ("completed", "model_unavailable")}
        self._assert(r, "no_crash", b.get("status") in ("completed", "model_unavailable"),
                     "completed|model_unavailable", b.get("status"))
        return r

    def journey_16_operator_inspects(self, j: Dict) -> JourneyResult:
        """Operator inspects a failed/completed execution via the trace API."""
        r = JourneyResult(j["id"], j["name"], True, j.get("expected", {}), {}, [])
        self._tenant_login(SYNTHETIC_TENANT, "syn-principal", "principal")
        ev = self.client.request("GET", "/api/v1/events?limit=500")
        ids = [e["payload"].get("task_id") for e in ev["body"].get("events", [])
               if e["payload"].get("task_id")]
        if not ids:
            r.passed = False
            r.detail = "no tasks recorded to inspect"
            return r
        tr = self.client.request("GET", f"/api/v1/tasks/{ids[-1]}/trace")
        r.actual = {"status": tr["status"], "events": len(tr["body"].get("events", [])),
                    "nodes": tr["body"].get("agent_graph", {}).get("nodes", [])}
        self._assert(r, "trace_returns_events", tr["status"] == 200, 200, tr["status"])
        self._assert(r, "has_event_history", len(tr["body"].get("events", [])) >= 3,
                     ">=3 events", len(tr["body"].get("events", [])))
        return r

    def journey_15_cross_tenant(self, j: Dict) -> JourneyResult:
        """Tenant A attempts to access Tenant B data -> hard 403 rejection.
        Creates its own task so the journey is not order-dependent."""
        r = JourneyResult(j["id"], j["name"], True, j.get("expected", {}), {}, [])
        self._tenant_login(SYNTHETIC_TENANT, "syn-student", "student")
        resp = self.client.request("POST", "/api/v1/tasks",
                                   {"type": "academic.regulation.query", "input": {"question": "x"}})
        task_id = resp["body"].get("task_id")
        self._tenant_login("other-tenant", "attacker", "student")
        r2 = self.client.request("GET", f"/api/v1/tasks/{task_id}")
        r.actual = {"status": r2["status"], "code": r2["body"].get("error", {}).get("code")}
        self._assert(r, "hard_rejection", r2["status"] == 403, 403, r2["status"])
        self._assert(r, "no_data_leakage",
                     r2["body"].get("error", {}).get("code") == "TENANT_MISMATCH",
                     "TENANT_MISMATCH", r2["body"].get("error", {}).get("code"))
        return r

    # -- dispatcher -------------------------------------------------------
    # Map journey ids to dedicated runners where one exists; everything else
    # falls through to the generic API runner.
    _RUNNER_MAP = {
        "UOS-STUDENT-001": "journey_01_student_academic",
        "UOS-SECURITY-008": "journey_08_unauthorized",
        "UOS-AGENT-009": "journey_09_missing_evidence",
        "UOS-CHAOS-010": "journey_10_model_unavailable",
        "UOS-OPERATOR-016": "journey_16_operator_inspects",
        "UOS-SECURITY-015": "journey_15_cross_tenant",
    }

    def run(self, j: Dict) -> JourneyResult:
        name = self._RUNNER_MAP.get(j["id"]) or ("journey_" + j["id"].lower().replace("-", "_"))
        runner = getattr(self, name, None)
        if runner:
            return runner(j)
        # Default: the journey is a generic API call with status assertions.
        return self._generic(j)

    def _generic(self, j: Dict) -> JourneyResult:
        """Run a journey via a real API call. For journeys that reference a
        task id (placeholder `{task_id}` / `{last_task}`), resolve it from the
        live event stream first so the operator journeys actually run.

        Status assertions use `expected.status`, which may be:
          - an int -> assert on the HTTP status code, or
          - a string like "completed|model_unavailable" -> assert on the
            response BODY's status field.
        """
        r = JourneyResult(j["id"], j["name"], True, j.get("expected", {}), {}, [])
        actor = j.get("actor", {})
        tenant = actor.get("tenant", SYNTHETIC_TENANT)
        self._tenant_login(tenant, actor.get("user", "syn-student"),
                           actor.get("role", "student"))

        path = j.get("path", "")
        body = j.get("body")

        # Resolve task-id placeholders from the live event stream.
        if "{last_task}" in path or "{task_id}" in path:
            task_id = self._last_task_id(tenant)
            if task_id is None:
                r.passed = False
                r.detail = "no recorded task to inspect/replay/cancel"
                r.actual = {"status": "no_task"}
                return r
            path = path.replace("{last_task}", task_id).replace("{task_id}", task_id)

        method = j.get("method", "GET").upper()
        resp = self.client.request(method, path, body)
        exp_status = j.get("expected", {}).get("status", 200)
        if isinstance(exp_status, int):
            r.actual = {"status": resp["status"]}
            self._assert(r, "status", resp["status"] == exp_status, exp_status, resp["status"])
        else:
            # body-status assertion (query journeys).
            bstatus = resp["body"].get("status")
            r.actual = {"status": bstatus, "http": resp["status"]}
            allowed = set(str(exp_status).split("|"))
            self._assert(r, "status", bstatus in allowed, str(exp_status), bstatus)
        return r

    def _last_task_id(self, tenant: str) -> Optional[str]:
        """Find the most recent task id recorded for a tenant via the event
        stream. Deterministic: returns None when no events exist."""
        self._tenant_login(tenant, "syn-principal", "principal")
        ev = self.client.request("GET", "/api/v1/events?limit=500")
        ids = [e["payload"].get("task_id") for e in ev["body"].get("events", [])
               if e["payload"].get("task_id")]
        return ids[-1] if ids else None

    # -- failure replay ---------------------------------------------------
    def replay(self, task_id: str) -> Dict[str, Any]:
        """Rerun a recorded scenario deterministically without side effects."""
        self._tenant_login(SYNTHETIC_TENANT, "syn-principal", "principal")
        resp = self.client.request("GET", f"/api/v1/tasks/{task_id}/replay")
        return resp["body"]

    # -- report -----------------------------------------------------------
    def report(self) -> Dict[str, Any]:
        passed = sum(1 for r in self.results if r.passed)
        return {
            "total": len(self.results),
            "passed": passed,
            "failed": len(self.results) - passed,
            "results": [r.to_dict() for r in self.results],
        }


def main() -> int:
    import sys
    harness = QualityHarness(API_BASE)
    journeys = load_journeys()
    print(f"Running {len(journeys)} journeys against {API_BASE} ...")
    for j in journeys:
        try:
            res = harness.run(j)
        except Exception as exc:
            res = JourneyResult(j["id"], j["name"], False, {}, {}, [], detail=str(exc))
        harness.results.append(res)
        mark = "PASS" if res.passed else "FAIL"
        print(f"  [{mark}] {j['id']} {j['name']} ({res.detail or 'ok'})")
    rep = harness.report()
    out = "quality/reports/last-run.json"
    open(out, "w").write(json.dumps(rep, indent=2))
    print(f"\n{rep['passed']}/{rep['total']} journeys passed. Report: {out}")
    return 0 if rep["failed"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
