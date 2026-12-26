"""Tests for the ClamAV malware scanner and file-type verifier.

Covers:
- ClamAVScanner with a mocked socket returns a clean ScanResult when
  clamd responds "INSTREAM: streaming scan succeeded, virus found: 0"
- ClamAVScanner flags when clamd responds with "virus found: 1" and
  reports the detected virus name
- ClamAVScanner raises ScannerUnavailable when the daemon is
  unreachable (socket factory raises)
- FiletypeVerifier (manual magic-byte path) quarantines a file that
  claims application/pdf but contains PNG magic bytes
- FiletypeVerifier accepts PDF bytes claimed as application/pdf
- The orchestrator's security stage quarantines a document on a MIME
  mismatch detected by the FiletypeVerifier (FILETYPE_MISMATCH)
- An unconfigured ClamAVScanner does not run the malware stage — the
  pipeline continues without a malware check (not a failure)

The tests never require ClamAV or libmagic to be installed; the socket
and detector are mocked.
"""
from __future__ import annotations

import sys
from pathlib import Path
from unittest import mock

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.security import (  # noqa: E402
    ClamAVScanner,
    FiletypeVerification,
    FiletypeVerifier,
    NoOpScanner,
    ScanResult,
    ScannerUnavailable,
)
from document_intelligence.orchestrator import (  # noqa: E402
    DocumentIntelligenceOrchestrator,
)

TENANT = "cccc-cccc-cccc-cccc-cccccccccccc"


# ---------------------------------------------------------------------------
# Mock socket helpers
# ---------------------------------------------------------------------------
class _MockSocket:
    """Captures everything the scanner sends and replays a canned
    INSTREAM response on recv()."""

    def __init__(self, response: str) -> None:
        self._response = response.encode("utf-8")
        self.sent: list[bytes] = []
        self._pos = 0
        self.shutdown_called = 0

    def sendall(self, data: bytes) -> None:
        self.sent.append(data)

    def shutdown(self, how: int) -> None:  # noqa: ARG002
        self.shutdown_called += 1

    def close(self) -> None:
        pass

    def recv(self, n: int) -> bytes:  # noqa: ARG002
        chunk = self._response[self._pos: self._pos + n]
        self._pos += n
        return chunk


def _make_scanner(response: str,
                  host: str = "10.0.0.1",
                  port: int = 3310) -> ClamAVScanner:
    """Build a ClamAVScanner whose socket factory returns a mock socket
    that replays ``response``."""
    sock = _MockSocket(response)
    factory = mock.Mock(side_effect=OSError("mock connection refused")) if \
        response is None else mock.Mock(return_value=sock)

    scanner = ClamAVScanner(host=host, port=port, socket_factory=factory)
    return scanner


def _make_unconfigured_scanner() -> ClamAVScanner:
    """ClamAVScanner with no CLAMAV_HOST env and the default host."""
    with mock.patch.dict(
        "os.environ",
        {k: v for k, v in __import__("os").environ.items()
         if k not in ("CLAMAV_HOST", "CLAMAV_PORT")},
        clear=False,
    ):
        return ClamAVScanner(host="127.0.0.1", port=3310)


def _csv_upload(orch: DocumentIntelligenceOrchestrator,
                text: str = "name,startDate\nAlice,2027-01-01\n",
                filename: str = "a.csv") -> str:
    data = text.encode("utf-8")
    up = orch.upload_document(
        tenant_id=TENANT, user_id="u1", filename=filename,
        data=data, mime_type="text/csv",
        context={"_file_data": data},
    )
    return up["document"]["id"]


# ---------------------------------------------------------------------------
# ClamAVScanner — INSTREAM protocol
# ---------------------------------------------------------------------------
def test_clamav_clean_response_returns_clean_scanner():
    scanner = _make_scanner(
        "INSTREAM: streaming scan succeeded, virus found: 0")
    result = scanner.scan(b"hello world", "doc.txt", "text/plain")
    assert isinstance(result, ScanResult)
    assert result.clean is True
    assert result.scanner == "clamav"
    assert result.detail["virus_name"] is None
    assert "INSTREAM" in result.detail["raw"]


def test_clamav_flags_virus_found_response():
    scanner = _make_scanner(
        "INSTREAM: streaming scan succeeded, virus found: 1\n"
        "INSTREAM: Test.EICAR-2 FOUND")
    result = scanner.scan(b"eicar", "eicar.txt", "text/plain")
    assert result.clean is False
    assert result.detail["virus_name"] == "Test.EICAR-2"


def test_clamav_unavailable_daemon_raises_scanner_unavailable():
    # Force the socket factory to raise so the scanner reports the
    # daemon is unreachable without crashing the pipeline.
    def _raise(host: str, port: int):  # noqa: ARG001
        raise ConnectionRefusedError(
            f"[Errno 111] Connection refused ({host}:{port})")

    scanner = ClamAVScanner(host="10.1.1.1", port=3310,
                            socket_factory=_raise)
    with pytest.raises(ScannerUnavailable):
        scanner.scan(b"data", "a.txt", "text/plain")


def test_clamav_uses_injected_backend_when_supplied():
    class _FakeBackend:
        def scan(self, data, filename, mime_type):
            return {"clean": False, "reasons": ["EICAR-TEST"]}

    scanner = ClamAVScanner(backend=_FakeBackend())
    res = scanner.scan(b"eicar", "a.txt", "text/plain")
    assert res.clean is False
    assert res.detail["reasons"] == ["EICAR-TEST"]
    # The socket path is never exercised when a backend is injected.


def test_clamav_unconfigured_is_not_configured():
    scanner = _make_unconfigured_scanner()
    assert scanner.is_configured() is False


def test_clamav_configured_when_env_host_set():
    with mock.patch.dict("os.environ", {"CLAMAV_HOST": "10.1.1.1"}):
        scanner = ClamAVScanner(host=None, port=None)
    assert scanner.is_configured() is True
    assert scanner.host == "10.1.1.1"


# ---------------------------------------------------------------------------
# FiletypeVerifier — manual magic-byte path
# ---------------------------------------------------------------------------
def test_filetype_verifier_quarantines_png_claimed_as_pdf():
    verifier = FiletypeVerifier(detector=None)  # force magic-byte table
    # PNG magic bytes, claimed as PDF — must be flagged.
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"fake image data"
    result = verifier.verify(png_bytes, "application/pdf")
    assert isinstance(result, FiletypeVerification)
    assert result.ok is False
    assert result.detected_type == "image/png"
    assert result.claimed_type == "application/pdf"
    assert result.method == "magic_bytes"


def test_filetype_verifier_accepts_matching_pdf_bytes():
    verifier = FiletypeVerifier(detector=None)
    pdf_bytes = b"%PDF-1.4\n%fake"
    result = verifier.verify(pdf_bytes, "application/pdf")
    assert result.ok is True
    assert result.detected_type == "application/pdf"


def test_filetype_verifier_accepts_zip_family_xlsx():
    verifier = FiletypeVerifier(detector=None)
    xlsx_bytes = b"PK\x03\x04" + b"sheet"
    # XLSX is a ZIP container, so the ZIP signature is compatible.
    result = verifier.verify(
        xlsx_bytes,
        "application/vnd.openxmlformats-officedocument."
        "spreadsheetml.sheet")
    assert result.ok is True
    assert result.detected_type == "application/zip"


def test_filetype_verifier_unknown_bytes_accepts_claim():
    verifier = FiletypeVerifier(detector=None)
    # No recognised magic-byte signature -> accept the claim.
    result = verifier.verify(b"plain text rows\n1,2\n", "text/csv")
    assert result.ok is True
    assert result.detected_type is None


def test_filetype_verifier_jpeG_claimed_as_png_mismatches():
    verifier = FiletypeVerifier(detector=None)
    jpeg_bytes = b"\xff\xd8\xff\xe0\x00" + b"jpeg data"
    result = verifier.verify(jpeg_bytes, "image/png")
    assert result.ok is False
    assert result.detected_type == "image/jpeg"


# ---------------------------------------------------------------------------
# Orchestrator security stage — FiletypeVerifier integration
# ---------------------------------------------------------------------------
def test_orchestrator_security_stage_quarantines_mime_mismatch():
    orch = DocumentIntelligenceOrchestrator(scanner=NoOpScanner())
    # A PNG image re-labelled as application/pdf must be quarantined.
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"fake image data"
    up = orch.upload_document(
        tenant_id=TENANT, user_id="u1", filename="report.pdf",
        data=png_bytes, mime_type="application/pdf",
        context={"_file_data": png_bytes},
    )
    doc_id = up["document"]["id"]
    result = orch.start_processing_sync(doc_id, TENANT, "u1")
    assert result.get("error") == "FILETYPE_MISMATCH"
    run = result["run"]
    assert run["status"] == "blocked"
    sec = run["stages"]["security_check"]
    assert sec["status"] == "blocked"
    assert sec["error_code"] == "FILETYPE_MISMATCH"
    # The document must stay quarantined.
    assert orch.stores.documents.get(doc_id).status == "quarantined"


def test_orchestrator_unconfigured_clamav_scanner_skips_malware_stage():
    # No CLAMAV_HOST in the environment and a default host -> the
    # malware stage is not run.  The document is clean (a CSV), so it
    # should complete.
    with mock.patch.dict(
        "os.environ",
        {k: v for k, v in __import__("os").environ.items()
         if k not in ("CLAMAV_HOST", "CLAMAV_PORT")},
        clear=False,
    ):
        scanner = ClamAVScanner(host="127.0.0.1", port=3310)
        orch = DocumentIntelligenceOrchestrator(scanner=scanner)
        doc_id = _csv_upload(orch)
        result = orch.start_processing_sync(doc_id, TENANT, "u1")
        # The malware stage was skipped, not blocked.
        assert result.get("error") != "MALWARE_SCAN_BLOCKED"
        # The run should have completed (or at least the security
        # stage recorded "complete").
        assert result["run"]["stages"]["security_check"]["status"] == "complete"


def test_orchestrator_configured_clamav_blocks_when_daemon_down():
    scanner = ClamAVScanner(
        host="10.9.9.9", port=3310,
        socket_factory=lambda h, p: (_ for _ in ()).throw(
            ConnectionRefusedError("no route to host")))
    orch = DocumentIntelligenceOrchestrator(scanner=scanner)
    doc_id = _csv_upload(orch)
    result = orch.start_processing_sync(doc_id, TENANT, "u1")
    assert result.get("error") == "MALWARE_SCAN_BLOCKED"
    assert result["run"]["status"] == "blocked"
    assert orch.stores.documents.get(doc_id).status == "quarantined"
