"""OCR and scanner integration tests.

Covers:
- ClamAVScanner mocked socket: clean when clamd reports clean, flags
  when INFECTION:1
- FiletypeVerifier detects PDF bytes claimed as PNG (mismatch)
- TesseractOcrBackend raises OcrBackendUnavailable when pytesseract is
  not importable
- extract_image_ocr with UOS_OCR_BACKEND=none returns a blocked
  ExtractionResult
- get_ocr_backend defaults to NoopOcrBackend; "tesseract" env selects
  TesseractOcrBackend
- backoff_delay produces positive delays within cap bounds
"""
from __future__ import annotations

import builtins
import sys
from pathlib import Path
from unittest import mock

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.extraction import extract_image_ocr
from document_intelligence.jobs import backoff_delay
from document_intelligence.ocr import (
    NoopOcrBackend,
    OcrBackendUnavailable,
    TesseractOcrBackend,
    get_ocr_backend,
)
from document_intelligence.security import ClamAVScanner, FiletypeVerifier


# ---------------------------------------------------------------------------
# ClamAVScanner with mocked socket
# ---------------------------------------------------------------------------
class _FakeSocket:
    def __init__(self, response: bytes):
        self._response = response

    def recv(self, n):
        if self._response:
            data = self._response
            self._response = b""
            return data
        return b""

    def sendall(self, data):
        pass

    def shutdown(self, how):
        pass

    def close(self):
        pass


def test_clamav_scanner_clean_when_clean(monkeypatch):
    """Mock socket returns clean verdict -> ScanResult.clean True."""
    from document_intelligence.security import ScanResult

    def fake_socket_factory(host, port):
        sock = _FakeSocket(b"INSTREAM: streaming scan succeeded, virus found: 0\n")
        return sock

    monkeypatch.setattr(
        "document_intelligence.security.ClamAVScanner._default_socket_factory",
        staticmethod(lambda h, p: fake_socket_factory(h, p)),
    )
    scanner = ClamAVScanner(host="127.0.0.1", port=3310)
    # Force configured
    monkeypatch.setenv("CLAMAV_HOST", "testhost")
    result = scanner.scan(b"dummy", "test.pdf", "application/pdf")
    assert result.clean is True


def test_clamav_scanner_flagged_when_infected(monkeypatch):
    """Mock socket returns INFECTION:1 -> ScanResult.clean False."""
    def fake_socket_factory(host, port):
        sock = _FakeSocket(b"INSTREAM: streaming scan succeeded, virus found: 1\n")
        return sock

    monkeypatch.setattr(
        "document_intelligence.security.ClamAVScanner._default_socket_factory",
        staticmethod(lambda h, p: fake_socket_factory(h, p)),
    )
    scanner = ClamAVScanner(host="127.0.0.1", port=3310)
    monkeypatch.setenv("CLAMAV_HOST", "testhost")
    result = scanner.scan(b"dummy", "test.pdf", "application/pdf")
    assert result.clean is False


# ---------------------------------------------------------------------------
# FiletypeVerifier mismatch detection
# ---------------------------------------------------------------------------
def test_filetype_verifier_detects_pdf_claimed_as_png():
    """PDF magic bytes claimed as PNG -> ok=False (mismatch)."""
    verifier = FiletypeVerifier()
    pdf_bytes = b"%PDF-1.4\n1 0 obj"
    v = verifier.verify(pdf_bytes, "image/png")
    assert v.ok is False
    assert v.detected_type == "application/pdf"


def test_filetype_verifier_accepts_matching_png():
    png_bytes = b"\x89PNG\r\n\x1a\n"
    v = verifier = FiletypeVerifier().verify(png_bytes, "image/png")
    assert v.ok is True


# ---------------------------------------------------------------------------
# TesseractOcrBackend raises when pytesseract missing
# ---------------------------------------------------------------------------
def test_tesseract_backend_raises_without_pytesseract(monkeypatch):
    real_import = builtins.__import__

    def fake_import(name, *args, **kwargs):
        if name == "pytesseract":
            raise ModuleNotFoundError("No module named 'pytesseract'")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", fake_import)
    backend = TesseractOcrBackend()
    with pytest.raises(OcrBackendUnavailable) as excinfo:
        backend.recognize(b"\xff\xd8\xff\xe0")
    assert "pytesseract" in str(excinfo.value)


# ---------------------------------------------------------------------------
# get_ocr_backend factory
# ---------------------------------------------------------------------------
def test_get_ocr_backend_defaults_to_noop(monkeypatch):
    monkeypatch.delenv("UOS_OCR_BACKEND", raising=False)
    backend = get_ocr_backend()
    assert isinstance(backend, NoopOcrBackend)


def test_get_ocr_backend_tesseract_when_env_set(monkeypatch):
    monkeypatch.setenv("UOS_OCR_BACKEND", "tesseract")
    backend = get_ocr_backend()
    assert isinstance(backend, TesseractOcrBackend)


# ---------------------------------------------------------------------------
# extract_image_ocr with no backend returns blocked result
# ---------------------------------------------------------------------------
def test_extract_image_ocr_no_backend_returns_blocked(monkeypatch):
    monkeypatch.setenv("UOS_OCR_BACKEND", "none")
    data = b"\xff\xd8\xff\xe0fake"
    result = extract_image_ocr(data, "fake.png")
    assert result.blocked is True
    assert result.blocked_code == "OCR_UNAVAILABLE"


# ---------------------------------------------------------------------------
# backoff_delay
# ---------------------------------------------------------------------------
def test_backoff_delay_within_bounds():
    d1 = backoff_delay(1)
    assert 0 < d1 <= 300.0
    d2 = backoff_delay(2)
    assert 0 < d2 <= 300.0
    d3 = backoff_delay(3)
    assert 0 < d3 <= 300.0
