"""Pluggable OCR backends for the Document Intelligence extraction layer.

The extractor's image path needs an OCR engine to turn PNG / JPEG /
TIFF bytes into text.  This module abstracts that engine behind a small
:class:`OcrBackend` protocol so a deployment can choose:

- :class:`TesseractOcrBackend` — real OCR via ``pytesseract`` + PIL.
  The libraries are imported inside :meth:`recognize` so the module
  itself stays importable on hosts where tesseract is not installed.
  When either dependency is missing, a clear
  :class:`OcrBackendUnavailable` error is raised instead of an opaque
  ``ImportError``.
- :class:`NoopOcrBackend` — the default.  Always reports the image as
  blocked with the stable code :data:`BLOCKED_OCR_UNAVAILABLE` so the
  pipeline can fall back to manual mapping.

The :func:`get_ocr_backend` factory picks a backend from the
``UOS_OCR_BACKEND`` environment variable (``"tesseract"`` or
``"none"``), defaulting to :class:`NoopOcrBackend` when the variable is
unset.
"""
from __future__ import annotations

import os
from typing import Any, Protocol, runtime_checkable

#: Blocked-result code the Noop backend (and the extraction layer) use
#: when no OCR engine is available.
BLOCKED_OCR_UNAVAILABLE = "OCR_UNAVAILABLE"


@runtime_checkable
class OcrBackend(Protocol):
    """A pluggable OCR engine.

    ``recognize`` must return the recognised text.  Backends that
    cannot recognise the image (missing dependency, unreadable bytes,
    empty result) may raise :class:`OcrBackendUnavailable` or return a
    sentinel string; the extraction layer translates the failure into a
    blocked :class:`~document_intelligence.extraction.ExtractionResult`.
    """

    @property
    def name(self) -> str:
        ...

    def recognize(self, image_bytes: bytes) -> str:
        ...


class OcrBackendUnavailable(Exception):
    """Raised when a configured OCR backend cannot actually run
    (e.g. ``pytesseract`` or ``PIL`` is not installed on this host).

    The pipeline must not crash on this: it records a blocked result so
    manual mapping can still proceed."""


class TesseractOcrBackend:
    """OCR backend backed by the Tesseract engine (pytesseract + PIL).

    The ``pytesseract`` and ``PIL`` imports are deferred to
    :meth:`recognize` so this class can be constructed (and the module
    imported) on systems where neither library is installed.  Calling
    :meth:`recognize` on such a system raises
    :class:`OcrBackendUnavailable` with an actionable install hint."""

    def __init__(self, oem: Any = None, lang: str = "eng") -> None:
        # ``oem`` / ``lang`` are passthrough options for
        # pytesseract.image_to_string when the backend is used in
        # production; the default ``oem`` lets pytesseract pick its
        # engine.
        self._oem = oem
        self._lang = lang

    @property
    def name(self) -> str:
        return "tesseract"

    def recognize(self, image_bytes: bytes) -> str:
        try:
            import pytesseract  # type: ignore
        except ImportError as exc:
            raise OcrBackendUnavailable(
                "pytesseract is not installed. Install it with "
                "'pip install pytesseract' and the tesseract-ocr "
                "system package, or set UOS_OCR_BACKEND=none."
            ) from exc
        try:
            from PIL import Image  # type: ignore
            import io
        except ImportError as exc:
            raise OcrBackendUnavailable(
                "Pillow (PIL) is not installed. Install it with "
                "'pip install Pillow', or set UOS_OCR_BACKEND=none."
            ) from exc

        try:
            img = Image.open(io.BytesIO(image_bytes))
            kwargs: dict = {"lang": self._lang}
            if self._oem is not None:
                kwargs["oem"] = self._oem
            text = pytesseract.image_to_string(img, **kwargs)
            return text.strip()
        except OcrBackendUnavailable:
            raise
        except Exception as exc:
            # Treat unreadable / corrupt images as unavailable so the
            # pipeline falls back to a blocked extraction result.
            raise OcrBackendUnavailable(
                f"Tesseract OCR failed on the image: {exc}"
            ) from exc


class NoopOcrBackend:
    """Default backend: no OCR engine is available.

    ``recognize`` always raises :class:`OcrBackendUnavailable`; the
    extraction layer catches it and produces a blocked result with
    :data:`BLOCKED_OCR_UNAVAILABLE` so manual mapping can proceed."""

    @property
    def name(self) -> str:
        return "none"

    def recognize(self, image_bytes: bytes) -> str:
        raise OcrBackendUnavailable(
            f"No OCR backend configured (BLOCKED_{BLOCKED_OCR_UNAVAILABLE} "
            "result expected). Set UOS_OCR_BACKEND=tesseract with the "
            "tesseract-ocr and pytesseract packages installed to enable "
            "real OCR."
        )


def get_ocr_backend() -> OcrBackend:
    """Factory: pick an OCR backend from ``UOS_OCR_BACKEND``.

    - ``"tesseract"`` -> :class:`TesseractOcrBackend`
    - ``"none"``      -> :class:`NoopOcrBackend`
    - unset / unknown -> :class:`NoopOcrBackend` (safe default)
    """
    value = os.environ.get("UOS_OCR_BACKEND", "").strip().lower()
    if value == "tesseract":
        return TesseractOcrBackend()
    return NoopOcrBackend()
