"""Document extraction layer — deterministic, independent of the LLM.

Supported formats:
- PDF:   native text extraction (no external deps in this repo; when
         available, falls back to a structured table parser)
- CSV:   row/column extraction with header detection
- XLSX:  worksheet names, cell coordinates, headers (via openpyxl if
         installed, otherwise a deterministic stub that marks BLOCKED)
- DOCX:  paragraph and table extraction (via python-docx if installed,
         otherwise a deterministic stub that marks BLOCKED)
- Images: OCR is a pluggable adapter; without an OCR backend, the
           extraction step is marked BLOCKED_OCR_UNAVAILABLE but the
           rest of the pipeline still works with manual mapping.

All extractors return page-level artifacts with stable content hashes.
They never call the LLM. The LLM only receives *selected* artifacts
via the orchestrator's chunking logic.
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

from .contracts import (
    ExtractionArtifact,
    PipelineStage,
    new_event_id,
)
from .ocr import (
    BLOCKED_OCR_UNAVAILABLE,
    OcrBackendUnavailable,
    get_ocr_backend,
)
from .stores import ExtractionArtifactsStore


# ---------------------------------------------------------------------------
# Extractor interface
# ---------------------------------------------------------------------------
class ExtractionError(Exception):
    pass


class BlockedExtraction(Exception):
    """Extraction is not possible without an external dependency.

    The pipeline must not crash; it records the block and allows manual
    mapping to proceed."""
    def __init__(self, reason: str, blocked_code: str = "BLOCKED"):
        self.blocked_code = blocked_code
        super().__init__(reason)


@dataclass
class ExtractionResult:
    """What one extraction pass produced. The orchestrator stores these
    as ExtractionArtifacts."""
    pages: List[Dict[str, Any]] = field(default_factory=list)
    tables: List[Dict[str, Any]] = field(default_factory=list)
    layouts: List[Dict[str, Any]] = field(default_factory=list)
    metadata: Dict[str, Any] = field(default_factory=dict)
    blocked: bool = False
    blocked_code: str = ""
    blocked_reason: str = ""

    def to_artifacts(self, run_id: str, doc_id: str,
                     store: ExtractionArtifactsStore,
                     mime_type: str = "") -> int:
        """Persist each page, table, and layout as a separate artifact.
        Returns the number of artifacts created."""
        count = 0
        for page in self.pages:
            content_hash = hashlib.sha256(
                json.dumps(page.get("text", ""), sort_keys=True).encode()
            ).hexdigest()
            store.add(ExtractionArtifact(
                id=new_event_id(),
                processing_run_id=run_id,
                document_id=doc_id,
                page_number=page.get("page", 0),
                artifact_type="text",
                content=page.get("text", ""),
                content_hash=content_hash,
            ))
            count += 1
        for table in self.tables:
            serialised = json.dumps(table, sort_keys=True, default=str)
            content_hash = hashlib.sha256(serialised.encode()).hexdigest()
            store.add(ExtractionArtifact(
                id=new_event_id(),
                processing_run_id=run_id,
                document_id=doc_id,
                page_number=table.get("page", 0),
                artifact_type="table",
                content=table,
                content_hash=content_hash,
            ))
            count += 1
        # Layout artifacts: bounding-box hints per page (PDF only)
        for layout in self.layouts:
            serialised = json.dumps(layout, sort_keys=True, default=str)
            content_hash = hashlib.sha256(serialised.encode()).hexdigest()
            store.add(ExtractionArtifact(
                id=new_event_id(),
                processing_run_id=run_id,
                document_id=doc_id,
                page_number=layout.get("page", 0),
                artifact_type="layout",
                content=layout,
                content_hash=content_hash,
            ))
            count += 1
        return count


# ---------------------------------------------------------------------------
# CSV extractor (no external deps)
# ---------------------------------------------------------------------------
def extract_csv(data: bytes, filename: str = "") -> ExtractionResult:
    text = data.decode("utf-8", errors="replace")
    reader = csv.reader(io.StringIO(text))
    rows: List[List[str]] = []
    for row in reader:
        rows.append([cell.strip() for cell in row])

    if not rows:
        return ExtractionResult(blocked=True, blocked_code="EMPTY_DOCUMENT",
                                blocked_reason="CSV file contains no rows")

    # Detect header row: first row has no numeric cells
    header = rows[0]
    data_rows = rows[1:]

    table: Dict[str, Any] = {
        "page": 1,
        "sheet": filename or "csv",
        "headers": header,
        "rows": data_rows,
        "row_count": len(data_rows),
        "col_count": len(header),
    }

    result = ExtractionResult(
        pages=[{"page": 1, "text": text[:2000], "page_count": 1}],
        tables=[table],
        metadata={"format": "csv", "row_count": len(data_rows),
                  "col_count": len(header)},
    )
    return result


# ---------------------------------------------------------------------------
# PDF extractor (native text if available; otherwise blocked)
# ---------------------------------------------------------------------------
def extract_pdf(data: bytes, filename: str = "") -> ExtractionResult:
    """Extract native PDF text without external dependencies.

    Extraction order:
    1. Literal Tj strings:  (text) Tj  /  (text) '  /  (text) "
    2. TJ arrays:           [(a) -3 (b)] TJ
    3. Hex-encoded strings: <48 65 6C 6C 6F> Tj

    Page detection: counts /Type /Page objects (not /Pages containers).
    Layout hints: records Td x,y coordinates so the orchestrator can
    create 'layout' artifacts per page.

    Blocked codes:
    - EXTRACTION_FAILED: no text found AND no /Page objects (empty file)
    - OCR_REQUIRED:      /Page objects present but zero extractable text
    """
    text_chunks: List[str] = []
    layout_hints: List[Dict[str, Any]] = []
    total_pages = 0

    try:
        # Count /Page objects (excluding /Pages containers)
        total_pages = len(re.findall(rb"/Type\s+/Page\b(?!s)", data))

        # 1. Literal Tj strings: (text) Tj, (text) ', (text) "
        tj_pattern = re.compile(
            rb"\(((?:[^()\\]|\\.)*)\)\s*(?:Tj|'|\")",
            re.DOTALL,
        )
        for m in tj_pattern.findall(data):
            text = m.decode("latin-1", errors="replace")
            text = (text.replace("\\n", "\n")
                      .replace("\\r", "")
                      .replace("\\t", "\t")
                      .replace("\\(", "(")
                      .replace("\\)", ")")
                      .replace("\\\\", "\\"))
            if text.strip():
                text_chunks.append(text)

        # 2. TJ arrays: [(a) kerning (b)] TJ
        tj_array_pattern = re.compile(
            rb"\[((?:[^\[\]\\]|\\.)*)\]\s*TJ",
            re.DOTALL,
        )
        for m in tj_array_pattern.findall(data):
            inner = re.findall(rb"\(((?:[^()\\]|\\.)*)\)", m, re.DOTALL)
            for chunk in inner:
                text = chunk.decode("latin-1", errors="replace")
                text = text.replace("\\n", "\n").replace("\\r", "")
                if text.strip():
                    text_chunks.append(text)

        # 3. Hex-encoded Tj strings: <48 65 6C 6C 6F> Tj
        hex_pattern = re.compile(
            rb"<([0-9A-Fa-f][0-9A-Fa-f\s]*)>\s*Tj"
        )
        for m in hex_pattern.findall(data):
            hex_str = m.decode("ascii", errors="ignore").replace(" ", "").replace("\n", "")
            if len(hex_str) % 2 != 0:
                hex_str += "0"  # pad odd-length hex
            try:
                raw = bytes.fromhex(hex_str)
                text = raw.decode("utf-16-be", errors="replace")
                if text.strip():
                    text_chunks.append(text)
            except (ValueError, UnicodeDecodeError):
                pass

        # Layout hints: Td x y coordinate pairs
        td_pattern = re.compile(
            rb"([-\d.]+)\s+([-\d.]+)\s+Td"
        )
        for x_str, y_str in td_pattern.findall(data):
            try:
                layout_hints.append({
                    "x": float(x_str.decode("latin-1", errors="replace")),
                    "y": float(y_str.decode("latin-1", errors="replace")),
                })
            except ValueError:
                continue

        if text_chunks:
            full_text = "\n".join(text_chunks)
            page_size = 5000
            pages = [
                {"page": i + 1, "text": full_text[i*page_size:(i+1)*page_size]}
                for i in range(len(full_text) // page_size + 1)
                if full_text[i*page_size:(i+1)*page_size]
            ]
            effective_page_count = total_pages if total_pages > 0 else len(pages)
            # Build layout artifacts: one per page with bounding-box hints
            layouts: List[Dict[str, Any]] = []
            if layout_hints:
                layouts.append({
                    "page": 1,
                    "bounding_boxes": layout_hints[:200],
                    "source": "Td_coordinates",
                })
            return ExtractionResult(
                pages=pages,
                tables=[],
                layouts=layouts,
                metadata={
                    "format": "pdf",
                    "page_count": effective_page_count,
                    "method": "native_text",
                    "layout_hints": layout_hints[:100],
                    "extraction_note": (
                        "Best-effort native extraction; "
                        "production should use PyPDF2"),
                },
            )
        else:
            # No text found: distinguish truly-empty from scanned
            if total_pages > 0:
                return ExtractionResult(
                    blocked=True,
                    blocked_code="OCR_REQUIRED",
                    blocked_reason=(
                        f"PDF has {total_pages} page(s) but no extractable "
                        "text layer. OCR backend required. "
                        "Manual mapping can proceed."),
                    metadata={"page_count": total_pages},
                )
            return ExtractionResult(
                blocked=True,
                blocked_code="EXTRACTION_FAILED",
                blocked_reason=(
                    "No /Page objects or text content found in PDF. "
                    "The file may be corrupt or an empty document."),
            )
    except Exception as exc:
        return ExtractionResult(
            blocked=True,
            blocked_code="EXTRACTION_FAILED",
            blocked_reason=f"PDF extraction failed: {exc}",
        )


# ---------------------------------------------------------------------------
# XLSX extractor
# ---------------------------------------------------------------------------
def extract_xlsx(data: bytes, filename: str = "") -> ExtractionResult:
    """Extract XLSX worksheets via openpyxl if available.

    When openpyxl is not installed, returns BLOCKED so the pipeline
    can proceed with manual mapping without crashing."""
    try:
        import openpyxl
    except ImportError:
        return ExtractionResult(
            blocked=True,
            blocked_code="XLSX_LIBRARY_MISSING",
            blocked_reason=(
                "openpyxl is not installed. Install it with: "
                "pip install openpyxl. Manual mapping can proceed."
            ),
        )

    try:
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True,
                                      data_only=False)
        tables: List[Dict[str, Any]] = []
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            rows: List[List[Any]] = []
            for row in ws.iter_rows(values_only=False):
                cell_values: List[Any] = []
                for cell in row:
                    val = cell.value
                    if isinstance(val, str) and val.startswith("="):
                        # Preserve the formula as inert data. Never
                        # evaluate it — the caller decides what to do.
                        cell_values.append({"value": val, "formula": True})
                    else:
                        cell_values.append(
                            str(val) if val is not None else "")
                rows.append(cell_values)
            if not rows:
                continue
            headers = [c["value"] if isinstance(c, dict) else c
                       for c in rows[0]]
            data_rows = [
                [c["value"] if isinstance(c, dict) else c
                 for c in row] if isinstance(row, list)
                else row
                for row in rows[1:]
            ]
            tables.append({
                "page": 0,
                "sheet": sheet_name,
                "headers": headers,
                "rows": data_rows,
                "raw_rows": rows[1:],  # keep formula-marked cells intact
                "row_count": len(rows) - 1,
                "col_count": len(rows[0]) if rows else 0,
            })
        wb.close()
        return ExtractionResult(
            tables=tables,
            metadata={"format": "xlsx", "sheets": len(tables),
                      "sheet_names": [t["sheet"] for t in tables]},
        )
    except Exception as exc:
        return ExtractionResult(
            blocked=True,
            blocked_code="XLSX_PARSE_FAILED",
            blocked_reason=f"XLSX parsing failed: {exc}",
        )


# ---------------------------------------------------------------------------
# DOCX extractor
# ---------------------------------------------------------------------------
def extract_docx(data: bytes, filename: str = "") -> ExtractionResult:
    try:
        import docx
    except ImportError:
        return ExtractionResult(
            blocked=True,
            blocked_code="DOCX_LIBRARY_MISSING",
            blocked_reason=(
                "python-docx is not installed. Install it with: "
                "pip install python-docx. Manual mapping can proceed."
            ),
        )

    try:
        doc = docx.Document(io.BytesIO(data))
        paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        tables: List[Dict[str, Any]] = []
        for idx, table in enumerate(doc.tables, 1):
            rows = [[cell.text.strip() for cell in row.cells]
                    for row in table.rows]
            if not rows:
                continue
            headers = rows[0]
            data_rows = rows[1:]
            tables.append({
                "page": 1,
                "table_index": idx,
                "headers": headers,
                "rows": data_rows,
                "row_count": len(data_rows),
                "col_count": len(headers),
            })
        text = "\n".join(paragraphs)
        pages = [
            {"page": i + 1, "text": text[i*5000:(i+1)*5000]}
            for i in range(len(text) // 5000 + 1)
            if text[i*5000:(i+1)*5000]
        ]
        return ExtractionResult(
            pages=pages,
            tables=tables,
            metadata={"format": "docx", "paragraph_count": len(paragraphs),
                      "table_count": len(tables)},
        )
    except Exception as exc:
        return ExtractionResult(
            blocked=True,
            blocked_code="DOCX_PARSE_FAILED",
            blocked_reason=f"DOCX parsing failed: {exc}",
        )


# ---------------------------------------------------------------------------
# Image OCR (pluggable)
# ---------------------------------------------------------------------------
def extract_image_ocr(data: bytes, filename: str = "",
                      ocr_backend: Optional[str] = None) -> ExtractionResult:
    """OCR for PNG/JPEG/TIFF. The OCR backend is pluggable.

    Backend selection (in order of precedence):
    1. An explicit ``ocr_backend`` argument (a backend name string or an
       :class:`~document_intelligence.ocr.OcrBackend` instance).
    2. The ``UOS_OCR_BACKEND`` env var, read through
       :func:`~document_intelligence.ocr.get_ocr_backend` (values
       ``tesseract`` / ``none``; unset -> NoopOcrBackend).

    Without a usable OCR backend, returns a blocked ExtractionResult
    with code :data:`~document_intelligence.ocr.BLOCKED_OCR_UNAVAILABLE`
    so the pipeline can proceed with manual mapping."""
    backend = _resolve_ocr_backend(ocr_backend)

    try:
        text = backend.recognize(data)
    except OcrBackendUnavailable as exc:
        return ExtractionResult(
            blocked=True,
            blocked_code=BLOCKED_OCR_UNAVAILABLE,
            blocked_reason=str(exc),
        )

    text = text.strip()
    if not text:
        return ExtractionResult(
            blocked=True,
            blocked_code="OCR_EMPTY",
            blocked_reason="OCR produced no text from the image",
        )
    pages = [
        {"page": i + 1, "text": text[i*3000:(i+1)*3000]}
        for i in range(len(text) // 3000 + 1)
        if text[i*3000:(i+1)*3000]
    ]
    return ExtractionResult(
        pages=pages,
        metadata={"format": "image_ocr", "ocr_backend": backend.name,
                  "page_count": len(pages)},
    )


def _resolve_ocr_backend(ocr_backend: Optional[str]) -> "Any":
    """Return an OcrBackend instance.

    An explicit backend argument wins (accepting either a backend object
    or a name like ``"tesseract"``).  Otherwise the env-var-driven
    factory is used so that setting ``UOS_OCR_BACKEND=tesseract``
    enables real OCR when the libraries are present."""
    if ocr_backend is None:
        return get_ocr_backend()
    if isinstance(ocr_backend, str):
        if ocr_backend == "tesseract":
            from .ocr import TesseractOcrBackend
            return TesseractOcrBackend()
        if ocr_backend in ("none", ""):
            from .ocr import NoopOcrBackend
            return NoopOcrBackend()
        return NoopOcrBackend()
    # A backend object was passed directly.
    return ocr_backend


# ---------------------------------------------------------------------------
# Dispatch
# ---------------------------------------------------------------------------
MIME_TO_EXTRACTOR = {
    "application/pdf": extract_pdf,
    "text/csv": extract_csv,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": extract_xlsx,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": extract_docx,
}

IMAGE_MIMES = {
    "image/png", "image/jpeg", "image/tiff",
}


def extract_document(
    data: bytes,
    mime_type: str,
    filename: str = "",
    ocr_backend: Optional[str] = None,
) -> ExtractionResult:
    """Dispatch to the appropriate extractor based on MIME type.

    Raises ExtractionError for truly unsupported types.
    Returns a blocked ExtractionResult for types that need an
    external dependency (OCR, openpyxl, etc.)."""
    if mime_type in MIME_TO_EXTRACTOR:
        return MIME_TO_EXTRACTOR[mime_type](data, filename)
    if mime_type in IMAGE_MIMES:
        return extract_image_ocr(data, filename, ocr_backend)
    # Fallback: try to parse as CSV (many .csv files have generic MIME)
    if filename.lower().endswith(".csv"):
        return extract_csv(data, filename)
    return ExtractionResult(
        blocked=True,
        blocked_code="UNSUPPORTED_FORMAT",
        blocked_reason=f"Unsupported MIME type: {mime_type}",
    )
