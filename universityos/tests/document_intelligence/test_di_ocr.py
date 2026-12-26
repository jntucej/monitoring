"""Tests for the pluggable OCR backend factory and extraction wiring.

Covers:
- TesseractOcrBackend raises OcrBackendUnavailable when pytesseract is
  not importable (the import is mocked to fail so the test never
  requires tesseract to be installed)
- NoopOcrBackend raises OcrBackendUnavailable (the extraction layer
  turns that into a blocked result with code OCR_UNAVAILABLE)
- get_ocr_backend returns NoopOcrBackend when UOS_OCR_BACKEND is unset
- get_ocr_backend returns TesseractOcrBackend when UOS_OCR_BACKEND is
  set to "tesseract"
- extract_image_ocr with UOS_OCR_BACKEND=none returns a blocked
  ExtractionResult with code OCR_UNAVAILABLE
- extract_image_ocr with an explicit NoopOcrBackend instance returns
  the same blocked result

The tests never require tesseract, pytesseract, or Pillow to be
installed; every import that could be missing is mocked.
"""
from __future__ import annotations

import builtins
import sys
from pathlib import Path
from types import ModuleType
from unittest import mock

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "services"))

from document_intelligence.extraction import (  # noqa: E402
    ExtractionResult,
    extract_image_ocr,
)
from document_intelligence.ocr import (  # noqa: E402
    BLOCKED_OCR_UNAVAILABLE,
    NoopOcrBackend,
    OcrBackend,
    OcrBackendUnavailable,
    TesseractOcrBackend,
    get_ocr_backend,
)


def _purge_env(monkeypatch: pytest.MonkeyPatch, *names: str) -> None:
    for name in names:
        monkeypatch.delenv(name, raising=False)


# ---------------------------------------------------------------------------
# TesseractOcrBackend — dependency-missing behaviour
# ---------------------------------------------------------------------------
def test_tesseract_backend_raises_when_pytesseract_unimportable(
        monkeypatch: pytest.MonkeyPatch):
    """pytesseract import fails -> OcrBackendUnavailable, not
    ImportError."""
    real_import = builtins.__import__

    def fake_import(name: str, *args, **kwargs):
        if name == "pytesseract":
            raise ModuleNotFoundError(
                "No module named 'pytesseract'")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", fake_import)

    backend = TesseractOcrBackend()
    assert backend.name == "tesseract"
    with pytest.raises(OcrBackendUnavailable) as exc:
        backend.recognize(b"\x89PNG\r\n\x1a\nfake")
    assert "pytesseract" in str(exc.value)


def test_tesseract_backend_raises_when_pillow_unimportable(
        monkeypatch: pytest.MonkeyPatch):
    """pytesseract present but PIL missing -> OcrBackendUnavailable."""
    real_import = builtins.__import__

    fake_pytess = ModuleType("pytesseract")
    fake_pytess.image_to_string = lambda *a, **k: ""

    def fake_import(name: str, *args, **kwargs):
        if name == "pytesseract":
            return fake_pytess
        if name == "PIL" or name.startswith("PIL."):
            raise ModuleNotFoundError("No module named 'PIL'")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", fake_import)

    backend = TesseractOcrBackend()
    with pytest.raises(OcrBackendUnavailable) as exc:
        backend.recognize(b"\xff\xd8\xff\xe0fake")
    assert "Pillow" in str(exc.value)


def test_tesseract_backend_returns_text_when_libraries_present(
        monkeypatch: pytest.MonkeyPatch):
    """With mocked pytesseract + PIL, recognize() returns the stripped
    text from the engine."""
    import io  # noqa: F401  (used by the real module, here just to keep
    # linters quiet that we reference it)

    recognized: list[str] = []

    fake_pytess = ModuleType("pytesseract")
    fake_pytess.image_to_string = (
        lambda img, **kw: "   Hello World   ")

    class _FakeImage:
        @staticmethod
        def open(buf) -> "_FakeImage":
            recognized.append("opened")
            return _FakeImage()

    fake_pil = ModuleType("PIL")
    fake_pil.Image = _FakeImage
    sys.modules["PIL"] = fake_pil
    sys.modules["pytesseract"] = fake_pytess

    try:
        backend = TesseractOcrBackend()
        text = backend.recognize(b"\x89PNGfake")
        assert text == "Hello World"
        assert recognized == ["opened"]
    finally:
        sys.modules.pop("pytesseract", None)
        sys.modules.pop("PIL", None)


# ---------------------------------------------------------------------------
# NoopOcrBackend
# ---------------------------------------------------------------------------
def test_noop_backend_raises_unavailable():
    backend = NoopOcrBackend()
    assert backend.name == "none"
    with pytest.raises(OcrBackendUnavailable):
        backend.recognize(b"\x89PNGfake")


def test_block_code_constant_is_stable():
    # The extraction layer and the orchestrator rely on this exact
    # string; lock it down.
    assert BLOCKED_OCR_UNAVAILABLE == "OCR_UNAVAILABLE"


# ---------------------------------------------------------------------------
# get_ocr_backend factory
# ---------------------------------------------------------------------------
def test_get_ocr_backend_defaults_to_noop_when_unset(
        monkeypatch: pytest.MonkeyPatch):
    _purge_env(monkeypatch, "UOS_OCR_BACKEND")
    backend = get_ocr_backend()
    assert isinstance(backend, NoopOcrBackend)
    assert isinstance(backend, OcrBackend)


def test_get_ocr_backend_tesseract_when_set(
        monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("UOS_OCR_BACKEND", "tesseract")
    backend = get_ocr_backend()
    assert isinstance(backend, TesseractOcrBackend)
    assert backend.name == "tesseract"


def test_get_ocr_backend_none_value_returns_noop(
        monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("UOS_OCR_BACKEND", "none")
    backend = get_ocr_backend()
    assert isinstance(backend, NoopOcrBackend)


def test_get_ocr_backend_case_insensitive(
        monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("UOS_OCR_BACKEND", "TESSERACT")
    backend = get_ocr_backend()
    assert isinstance(backend, TesseractOcrBackend)


def test_get_ocr_backend_unknown_value_defaults_to_noop(
        monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("UOS_OCR_BACKEND", "some-other-engine")
    backend = get_ocr_backend()
    assert isinstance(backend, NoopOcrBackend)


# ---------------------------------------------------------------------------
# extract_image_ocr wiring
# ---------------------------------------------------------------------------
def test_extract_image_ocr_blocked_when_env_is_none(
        monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("UOS_OCR_BACKEND", "none")
    result = extract_image_ocr(b"\x89PNG\r\n\x1a\nfake")
    assert isinstance(result, ExtractionResult)
    assert result.blocked is True
    assert result.blocked_code == "OCR_UNAVAILABLE"
    assert result.pages == []
    # The reason should mention the no-backend state.
    assert "UOS_OCR_BACKEND" in result.blocked_reason or \
        "OCR backend" in result.blocked_reason


def test_extract_image_ocr_blocked_when_env_unset(
        monkeypatch: pytest.MonkeyPatch):
    _purge_env(monkeypatch, "UOS_OCR_BACKEND")
    result = extract_image_ocr(b"\xff\xd8\xff\xe0fake")
    assert result.blocked is True
    assert result.blocked_code == "OCR_UNAVAILABLE"


def test_extract_image_ocr_explicit_noop_backend_blocks(
        monkeypatch: pytest.MonkeyPatch):
    _purge_env(monkeypatch, "UOS_OCR_BACKEND")
    result = extract_image_ocr(
        b"\x89PNGfake", filename="x.png",
        ocr_backend=NoopOcrBackend())
    assert result.blocked is True
    assert result.blocked_code == "OCR_UNAVAILABLE"


def test_extract_image_ocr_explicit_string_none_blocks(
        monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("UOS_OCR_BACKEND", "tesseract")
    # An explicit "none" argument overrides the env var.
    result = extract_image_ocr(b"\x89PNGfake", ocr_backend="none")
    assert result.blocked is True
    assert result.blocked_code == "OCR_UNAVAILABLE"


def test_extract_image_ocr_tesseract_env_with_mocked_imports(
        monkeypatch: pytest.MonkeyPatch):
    """UOS_OCR_BACKEND=tesseract plus mocked pytesseract/PIL returns a
    real (non-blocked) extraction result."""
    monkeypatch.setenv("UOS_OCR_BACKEND", "tesseract")

    fake_pytess = ModuleType("pytesseract")
    fake_pytess.image_to_string = lambda img, **kw: "   invoice text "

    class _FakeImage:
        @staticmethod
        def open(buf) -> "_FakeImage":
            return _FakeImage()

    fake_pil = ModuleType("PIL")
    fake_pil.Image = _FakeImage

    sys.modules["pytesseract"] = fake_pytess
    sys.modules["PIL"] = fake_pil
    try:
        result = extract_image_ocr(b"\x89PNGfake")
        assert result.blocked is False
        assert result.metadata.get("ocr_backend") == "tesseract"
        assert result.pages and result.pages[0]["text"] == "invoice text"
    finally:
        sys.modules.pop("pytesseract", None)
        sys.modules.pop("PIL", None)
