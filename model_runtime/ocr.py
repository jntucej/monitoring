"""model_runtime package — M2 OCR sidecar + PDF text-layer extraction.

Reads a scanned PDF from stdin, OCRs it with PaddleOCR (PP-OCRv6 Tiny) from
the isolated /opt/venvs/paddle environment when available, falls back to
Tesseract, and prints JSON to stdout:
    {
      "text": "...",
      "engine": "paddle" | "tesseract",
      "pages": N,
      "perPageMs": X,
      "peakRssMb": Y,
      "cpuTimeS": Z,
      "usedFallback": true|false
    }

This process is launched per-burst by model-runtime/ocr/index.ts and killed
afterwards, so it holds no resident memory between jobs. PaddleOCR itself is
a per-process import (in the isolated venv); nothing Paddle-related stays
loaded between bursts.

Language forwarding: --lang maps to Tesseract's -l and PaddleOCR's lang param.
"""
from __future__ import annotations

import io
import json
import os
import resource
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass

# PaddleOCR is installed in an isolated venv so its large dependency tree
# (paddlepaddle, paddlex, onnxruntime) never pollutes the host Python.
_PADDLE_VENV = os.environ.get("AI_PADDLE_VENV", "/opt/venvs/paddle")


@dataclass
class OcrResult:
    text: str
    engine: str
    pages: int
    per_page_ms: float
    peak_rss_mb: int = 0
    cpu_time_s: float = 0.0
    used_fallback: bool = False


def _render_pdf_pages(pdf_bytes: bytes, dpi: int = 200) -> list[bytes]:
    """Return JPEG/PNG page images. Uses PyMuPDF if present, else pdf2image (poppler)."""
    try:
        import warnings
        warnings.filterwarnings("ignore")
        try:
            import pymupdf as fitz  # type: ignore
        except ImportError:
            import fitz  # type: ignore

        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        imgs = []
        for page in doc:
            pix = page.get_pixmap(dpi=dpi)
            imgs.append(pix.tobytes("png"))
        doc.close()
        return imgs
    except Exception:
        pass

    import pdf2image  # type: ignore

    import tempfile
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        tmp.write(pdf_bytes)
        path = tmp.name
    pages = pdf2image.convert_from_path(path, dpi=dpi)
    out = []
    for p in pages:
        buf = io.BytesIO()
        p.save(buf, format="PNG")
        out.append(buf.getvalue())
    return out


def _ocr_image_paddle(image: bytes, lang: str) -> str:
    """Run PaddleOCR PP-OCRv6 Tiny on one page image, in the isolated venv.

    Launches the venv python as a child process so Paddle's ~600 MB of
    dependencies never enter this sidecar's own address space, and the
    child (and all of Paddle) is released when the child exits — nothing
    Paddle-related is resident between bursts.
    Returns the extracted text; raises if the venv is missing or inference fails.
    """
    if not os.path.isfile(f"{_PADDLE_VENV}/bin/python"):
        raise RuntimeError(f"paddle venv not found at {_PADDLE_VENV}")

    # Write the image to a temp file (PaddleOCR's CLI expects a path).
    import tempfile
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
        tmp.write(image)
        img_path = tmp.name

    try:
        script = (
            "import os, sys, warnings; warnings.filterwarnings('ignore')\n"
            "# PaddlePaddle 3.3 PIR executor has a oneDNN bug with PP-OCRv6; disable PIR.\n"
            "os.environ.setdefault('PADDLE_ENABLE_PIR_API', '0')\n"
            "from paddleocr import PaddleOCR\n"
            "ocr = PaddleOCR(\n"
            "    use_doc_orientation_classify=False,\n"
            "    use_doc_unwarping=False,\n"
            "    use_textline_orientation=False,\n"
            f"    lang='{lang}',\n"
            "    ocr_version='PP-OCRv6',\n"
            "    device='cpu',\n"
            ")\n"
            f"result = ocr.ocr('{img_path}')\n"
            "parts = []\n"
            "if result:\n"
            "    for row in result:\n"
            "        if isinstance(row, (list, tuple)) and len(row) == 2 and isinstance(row[1], str):\n"
            "            parts.append(row[1])\n"
            "        elif isinstance(row, (list, tuple)):\n"
            "            for cell in row:\n"
            "                if isinstance(cell, (list, tuple)) and len(cell) >= 2:\n"
            "                    parts.append(str(cell[1]))\n"
            "import sys as _s\n"
            "_s.stdout.write('\\n'.join(parts))\n"
        )
        proc = subprocess.run(
            [_PADDLE_VENV, "/bin/python", "-c", script],
            capture_output=True,
            timeout=300,
        )
        if proc.returncode != 0:
            raise RuntimeError(
                f"paddle ocr failed (rc={proc.returncode}): {proc.stderr.decode()[:300]}"
            )
        return proc.stdout.decode("utf-8", "ignore")
    finally:
        os.unlink(img_path)


def _ocr_image_tesseract(image: bytes, lang: str) -> str:
    """Run Tesseract on one page image. `lang` is forwarded directly to -l."""
    from PIL import Image  # type: ignore
    import subprocess

    img = Image.open(io.BytesIO(image))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    proc = subprocess.run(
        ["tesseract", "-", "stdout", "-l", lang],
        input=buf.getvalue(),
        capture_output=True,
        timeout=120,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"tesseract failed ({lang}): {proc.stderr.decode()[:200]}")
    return proc.stdout.decode("utf-8", "ignore")


def _ocr_image(image: bytes, lang: str, engine: list, used_fallback: list) -> str:
    """Run OCR on one page image.

    Prefers Paddle (PP-OCRv6 Tiny, in the isolated venv). Falls back to
    Tesseract when Paddle is unavailable or fails, recording that fact in
    `used_fallback[0]` so the caller can emit backend-failure telemetry.
    `engine[0]` is set to the backend that actually produced the text.
    """
    try:
        text = _ocr_image_paddle(image, lang)
        engine[0] = "paddle"
        return text
    except Exception:
        used_fallback[0] = True
        # Fall through to Tesseract.
    if shutil.which("tesseract"):
        text = _ocr_image_tesseract(image, lang)
        engine[0] = "tesseract"
        return text
    raise RuntimeError("no OCR backend available (install PaddleOCR venv or tesseract)")


def extract_pdf(
    pdf_bytes: bytes, lang: str = "eng", dpi: int = 200,
) -> OcrResult:
    t0 = time.perf_counter()
    images = _render_pdf_pages(pdf_bytes, dpi=dpi)
    if not images:
        raise ValueError("PDF produced no renderable pages")

    texts: list[str] = []
    engine = ["paddle"]          # default; _ocr_image overwrites with the real backend
    used_fallback = [False]
    for i, img in enumerate(images):
        text = _ocr_image(img, lang, engine, used_fallback)
        texts.append(text.strip())
        del img                 # free the page before the next one (memory protection)

    total_ms = time.perf_counter() - t0
    # Measure peak RSS of this process (includes Paddle when it was imported).
    peak_rss_kb = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    cpu_time = resource.getrusage(resource.RUSAGE_SELF).ru_utime + resource.getrusage(
        resource.RUSAGE_SELF
    ).ru_stime

    return OcrResult(
        text="\n\n".join(t for t in texts if t),
        engine=engine[0],
        pages=len(images),
        per_page_ms=round(total_ms / max(1, len(images)) * 1000, 1),
        peak_rss_mb=peak_rss_kb // 1024,
        cpu_time_s=round(cpu_time, 3),
        used_fallback=used_fallback[0],
    )


def main() -> int:
    pdf = sys.stdin.buffer.read()
    if not pdf:
        print(json.dumps({"error": "empty input"}))
        return 1
    args = sys.argv[1:]
    lang = "eng"
    dpi = 200
    if "--lang" in args:
        lang = args[args.index("--lang") + 1]
    if "--dpi" in args:
        dpi = int(args[args.index("--dpi") + 1])
    try:
        res = extract_pdf(pdf, lang=lang, dpi=dpi)
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"error": str(exc)}))
        return 2
    payload = json.dumps(res.__dict__)
    sys.stdout.write(payload + "\n")
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
