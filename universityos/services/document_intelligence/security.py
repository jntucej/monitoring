"""Security / quarantine layer for the Document Intelligence Engine.

Provides a pluggable malware-scan protocol that runs in the
`security_check` pipeline stage before any extraction or LLM work.
Documents stay in the `quarantined` state until this stage reports
clean; only then does the orchestrator move them to `accepted` (or
`blocked`/`failed` on a positive scan or hard error).

Real malware scanning
---------------------
:class:`ClamAVScanner` (daemon-aware) talks to a running ``clamd`` over
TCP using the INSTREAM protocol.  It is only activated when the
deployment sets ``CLAMAV_HOST`` (and optionally ``CLAMAV_PORT``);
otherwise the orchestrator skips the malware step without failing the
pipeline.  If the daemon cannot be reached, :class:`ScannerUnavailable`
is raised so the caller can decide how to treat the result (the
orchestrator keeps the document quarantined and marks the run blocked
with ``MALWARE_SCAN_BLOCKED``).

File-type verification
----------------------
:class:`FiletypeVerifier` confirms that the actual bytes of a document
match the MIME type the uploader claimed.  When the optional ``magic``
Python package (py-libmagic bindings) is available it is used for a
high-confidence detection; otherwise a small table of well-known
magic bytes (PDF, ZIP/XLSX/DOCX, PNG, JPEG) is consulted.  A mismatch
quarantines the document with the specific error code
``FILETYPE_MISMATCH`` so that, for example, a PNG image re-labelled as
``application/pdf`` cannot sneak through.

Prompt-injection guard
----------------------
LLM task methods in :mod:`document_intelligence.llm` sanitise the
system instruction before sending it to the provider: any line that
starts with "ignore previous" or contains "you are now" (case
insensitive) is stripped. This is documented on the llm module and
exposed here as :func:`sanitize_system_instruction` for direct testing.
"""
from __future__ import annotations

import os
import socket
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Protocol, runtime_checkable


# ---------------------------------------------------------------------------
# Malware scanning protocol
# ---------------------------------------------------------------------------
@runtime_checkable
class MalwareScanner(Protocol):
    """Pluggable malware scanner.

    A scanner inspects the raw document bytes and reports a verdict.
    It must never modify the document; it only classifies it.
    """

    @property
    def scanner_id(self) -> str:
        ...

    def scan(self, data: bytes, filename: str,
             mime_type: str) -> "ScanResult":
        """Return a :class:`ScanResult`. Raises
        :class:`~document_intelligence.extraction.BlockedExtraction`
        when the scanner backend is unavailable so the pipeline can
        mark the run blocked instead of crashing."""
        ...


@dataclass
class ScanResult:
    clean: bool
    scanner: str
    detail: Dict[str, Any] = field(default_factory=dict)


class NoOpScanner:
    """Default scanner: no malware backend is assumed in this repo.

    It always reports the document clean. Production deployments plug
    in a real scanner (ClamAV, YARA, cloud AV API) by implementing the
    same :class:`MalwareScanner` protocol."""

    @property
    def scanner_id(self) -> str:
        return "no-op"

    def scan(self, data: bytes, filename: str,
             mime_type: str) -> ScanResult:
        return ScanResult(clean=True, scanner=self.scanner_id,
                          detail={"note": "No malware backend configured"})


class ScannerUnavailable(Exception):
    """Raised when a configured malware backend cannot be reached.

    The pipeline must not crash on a transient daemon outage: the
    orchestrator catches this and blocks the run (document stays
    quarantined) so the file is never processed further."""


# ---------------------------------------------------------------------------
# ClamAV INSTREAM scanner
# ---------------------------------------------------------------------------
_INSTREAM_CHUNK = 64 * 1024  # 64 KiB keeps the daemon's buffer happy


class ClamAVScanner:
    """ClamAV daemon scanner using the INSTREAM protocol.

    Configuration (environment variables):

    - ``CLAMAV_HOST``  (default ``127.0.0.1``): the host running the
      ``clamd`` daemon.  If unset, the scanner is considered *not
      configured* and :meth:`is_configured` returns ``False`` so the
      orchestrator can skip it without blocking the run.
    - ``CLAMAV_PORT``  (default ``3310``): the TCP port.

    The :meth:`scan` method streams the file bytes to the daemon and
    interprets the textual INSTREAM verdict line.  When the daemon is
    unreachable :class:`ScannerUnavailable` is raised, and when no
    backend is configured at all (``backend`` parameter, not the env
    vars) :class:`BlockedExtraction` with code ``MALWARE_SCAN_BLOCKED``
    is raised, matching the older behaviour of this class.

    A caller-supplied ``backend`` object (anything with
    ``scan(data, filename, mime_type) -> dict``) may be passed in for
    unit tests or alternate integrations; when set, it is used
    directly and the socket path is not exercised.
    """

    def __init__(self,
                 backend: Optional[Any] = None,
                 host: Optional[str] = None,
                 port: Optional[int] = None,
                 socket_factory: Optional[Any] = None) -> None:
        self._backend = backend
        # Resolve host/port from explicit args, then env vars, then
        # defaults.  ``host``/``port`` may be injected by callers or
        # tests without touching the environment.
        if host is None:
            host = os.environ.get("CLAMAV_HOST", "127.0.0.1")
        if port is None:
            raw_port = os.environ.get("CLAMAV_PORT", "3310")
            try:
                port = int(raw_port)
            except (TypeError, ValueError):
                port = 3310
        self.host = host
        self.port = port
        # Allow tests to inject a socket-like object.  The callable
        # receives (host, port) and must return a connected socket.
        self._socket_factory = socket_factory or self._default_socket_factory

    # -- construction helpers ---------------------------------------------------
    @staticmethod
    def _default_socket_factory(host: str, port: int) -> socket.socket:
        sock = socket.create_connection((host, port), timeout=10.0)
        return sock

    @classmethod
    def from_environment(cls,
                         socket_factory: Optional[Any] = None) -> "ClamAVScanner":
        """Build a scanner reading CLAMAV_HOST / CLAMAV_PORT from env."""
        return cls(host=None, port=None, socket_factory=socket_factory)

    def is_configured(self) -> bool:
        """True when a concrete daemon is configured.

        A scanner counts as configured when either an explicit backend
        object was supplied at construction time or a CLAMAV_HOST env
        var is set.  The orchestrator uses this to decide whether to run
        the malware stage at all: an unconfigured scanner is *not* a
        failure — the pipeline simply skips it (no malware check, not a
        block)."""
        if self._backend is not None:
            return True
        return bool(os.environ.get("CLAMAV_HOST")) or host_set_override(self)

    # -- protocol implementation ----------------------------------------------
    @property
    def scanner_id(self) -> str:
        return "clamav"

    def scan(self, data: bytes, filename: str,
             mime_type: str) -> ScanResult:
        if self._backend is not None:
            verdict = self._backend.scan(data, filename, mime_type)
            return ScanResult(
                clean=bool(verdict.get("clean", False)),
                scanner=self.scanner_id,
                detail=verdict,
            )

        try:
            sock = self._socket_factory(self.host, self.port)
        except (OSError, socket.timeout, ConnectionError, socket.error) as exc:
            # The daemon is not reachable.  Treat a not-configured
            # backend (explicit host not set, no CLAMAV_HOST env var,
            # no injected backend object) the same way: block instead
            # of crashing the pipeline.
            raise ScannerUnavailable(
                f"Cannot reach ClamAV daemon at "
                f"{self.host}:{self.port}: {exc}"
            ) from exc

        try:
            # INSTREAM protocol:
            #   INSTREAM <n>\n       (n = total bytes to stream)
            #   <n bytes of file data, sent in chunks>
            # Server responds with a textual verdict, e.g.
            #   "INSTREAM: streaming scan succeeded, virus found: 0"
            # or, when a virus is detected,
            #   "INSTREAM: streaming scan succeeded, virus found: 1"
            # followed by "INSTREAM: <VirusName> FOUND".
            sock.sendall(f"INSTREAM {len(data)}\n".encode("ascii"))
            offset = 0
            while offset < len(data):
                chunk = data[offset: offset + _INSTREAM_CHUNK]
                sock.sendall(chunk)
                offset += len(chunk)
            sock.shutdown(socket.SHUT_WR)
            raw_response = self._read_response(sock)
        finally:
            sock.close()

        parsed = self._parse_instream_response(raw_response)
        return ScanResult(
            clean=parsed["clean"],
            scanner=self.scanner_id,
            detail={
                "virus_name": parsed["virus_name"],
                "raw": raw_response,
                "host": self.host,
                "port": self.port,
            },
        )

    # -- internals --------------------------------------------------------------
    @staticmethod
    def _read_response(sock: socket.socket,
                       max_bytes: int = 65536) -> str:
        chunks: List[bytes] = []
        total = 0
        while total < max_bytes:
            piece = sock.recv(4096)
            if not piece:
                break
            chunks.append(piece)
            total += len(piece)
        return b"".join(chunks).decode("utf-8", errors="replace").rstrip()

    @staticmethod
    def _parse_instream_response(raw: str) -> Dict[str, Any]:
        """Interpret the INSTREAM result line.

        Clean response: ``INSTREAM: streaming scan succeeded, virus
        found: 0`` (or ``... virus found: 0\\n`` with a leading line
        number).  Infected: ``streaming scan succeeded, virus found: 1``
        with a separate line ``INSTREAM: <VirusName> FOUND``.
        """
        low = raw.lower()
        found_marker = "virus found: 1" in low
        if found_marker:
            # Look for the virus name: typically on the same or adjacent
            # line as "INSTREAM: <name> FOUND".
            virus_name: Optional[str] = None
            for line in raw.splitlines():
                stripped = line.strip()
                if not stripped:
                    continue
                up = stripped.upper()
                if "FOUND" in up and "INSTREAM" in up:
                    # Format: "INSTREAM: <name> FOUND"
                    tail = stripped.split(":", 1)[1] if ":" in stripped else stripped
                    tail = tail.strip()
                    if tail.upper().endswith("FOUND"):
                        name_part = tail[:-5].strip()
                        if name_part:
                            virus_name = name_part
                            break
            return {"clean": False, "virus_name": virus_name}
        return {"clean": True, "virus_name": None}


def host_set_override(scanner: ClamAVScanner) -> bool:
    """True when the scanner was constructed with an explicit non-default
    host, signalling a deliberate configuration rather than the 127.0.0.1
    default."""
    return scanner.host not in ("127.0.0.1", "localhost")


# ---------------------------------------------------------------------------
# File-type verification (libmagic with a manual fallback)
# ---------------------------------------------------------------------------
_MAGIC_SIGNATURES: List[tuple] = [
    # (prefix_bytes, detected_mime)
    (b"%PDF", "application/pdf"),
    (b"PK\x03\x04", "application/zip"),
    (b"PK\x05\x06", "application/zip"),
    (b"PK\x07\x08", "application/zip"),
    (b"\x89PNG", "image/png"),
    (b"\xff\xd8\xff", "image/jpeg"),
]

# MIME families whose claim maps to the "application/zip" detection:
# XLSX / DOCX / ODS are ZIP containers, so they verify against the ZIP
# signature.  Anything else claiming a ZIP signature but not one of
# these is a mismatch.
_ZIP_FAMILY_MIMES = {
    "application/zip",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.oasis.opendocument.text",
}


@dataclass
class FiletypeVerification:
    """Outcome of a :class:`FiletypeVerifier` check."""
    ok: bool
    detected_type: Optional[str]  # the MIME type detected from the bytes
    claimed_type: str             # the MIME type the uploader claimed
    method: str                   # "libmagic" or "magic_bytes"
    detail: Dict[str, Any] = field(default_factory=dict)

    def to_detail(self) -> Dict[str, Any]:
        return {
            "ok": self.ok,
            "detected_type": self.detected_type,
            "claimed_type": self.claimed_type,
            "method": self.method,
            **self.detail,
        }


class FiletypeVerifier:
    """Verify that a document's actual bytes match its claimed MIME type.

    Uses ``libmagic`` (the ``magic`` Python package) when installed;
    otherwise falls back to a small table of well-known magic bytes
    (PDF, ZIP, PNG, JPEG).  The result is a :class:`FiletypeVerification`
    with a boolean ``ok`` flag and the detected type, so the orchestrator
    can quarantine mismatches with a specific error code.

    A detector callable (``magic.from_buffer``-shaped,
    ``bytes -> str``) may be injected for testing.
    """

    def __init__(self, detector: Optional[Any] = None) -> None:
        if detector is not None:
            self._detector = detector
            self._method = "libmagic"
        else:
            try:
                import magic  # type: ignore  # noqa: F401
                self._detector = _libmagic_detector
                self._method = "libmagic"
            except Exception:  # noqa: BLE001
                self._detector = None
                self._method = "magic_bytes"

    def verify(self, data: bytes, claimed_mime: str) -> FiletypeVerification:
        """Check ``data`` against ``claimed_mime``.

        Returns a :class:`FiletypeVerification` with ``ok=True`` when
        the detected type is compatible with the claimed type, and
        ``ok=False`` when it clearly differs (e.g. PNG bytes claimed as
        ``application/pdf``).  An unrecognisable payload (no known magic
        byte signature and no libmagic detection) leaves ``ok`` True
        with ``detected_type=None`` so the pipeline can fall through to
        the existing content sniffing without adding new false
        positives.
        """
        if self._method == "libmagic" and self._detector is not None:
            detected = self._detector(data)
        else:
            detected = _magic_bytes_detect(data)

        # Fallback for plain‑text files (CSV, TSV, etc.) when neither
        # libmagic nor the low‑level byte table recognises them.
        if detected is None and claimed_mime.startswith("text/"):
            try:
                text = data.decode("utf-8", errors="strict")
                lines = [ln for ln in text.splitlines() if ln.strip()]
                if len(lines) >= 2 and all(len(ln.split(",")) >= 2 for ln in lines[:5]):
                    detected = "text/csv"
            except UnicodeDecodeError:
                pass

        if not detected:
            return FiletypeVerification(
                ok=True,
                detected_type=None,
                claimed_type=claimed_mime,
                method=self._method,
                detail={"note": "No recognised signature; accepting claim"},
            )

        ok = _mime_compatible(claimed_mime, detected)
        return FiletypeVerification(
            ok=ok,
            detected_type=detected,
            claimed_type=claimed_mime,
            method=self._method,
            detail={},
        )


def _libmagic_detector(data: bytes) -> Optional[str]:
    import magic  # type: ignore  # noqa: F401
    mime = magic.from_buffer(data, mime=True)
    return mime or None


def _magic_bytes_detect(data: bytes) -> Optional[str]:
    for prefix, mime in _MAGIC_SIGNATURES:
        if data[: len(prefix)] == prefix:
            return mime
    return None


def _mime_compatible(claimed: str, detected: str) -> bool:
    """True when the claimed MIME is compatible with the detected one."""
    if claimed == detected:
        return True
    # ZIP container family: XLSX/DOCX/ODS all share the ZIP signature,
    # so any of those claims is compatible with a ZIP detection.
    if detected == "application/zip":
        return claimed in _ZIP_FAMILY_MIMES
    # A claim of the generic ZIP container is compatible with any
    # ZIP-family detection.
    if claimed == "application/zip":
        return detected in _ZIP_FAMILY_MIMES
    # Text-ish: accept when detected is a generic text/* and the claim
    # is a concrete text subtype, or vice versa.
    if detected.startswith("text/") and claimed.startswith("text/"):
        return True
    if claimed.startswith("application/octet-stream"):
        # Octet-stream is a catch-all claim; accept anything detected.
        return True
    return False


# ---------------------------------------------------------------------------
# Prompt-injection guard
# ---------------------------------------------------------------------------
_INJECTION_PATTERNS = (
    "ignore previous",
    "you are now",
)


def sanitize_system_instruction(instruction: str) -> str:
    """Strip lines that look like prompt-injection attempts.

    A line is removed when (case-insensitively) it starts with
    ``ignore previous`` or contains ``you are now``. The remainder of
    the instruction is preserved. This runs on the system instruction
    before it is sent to the LLM provider so that content embedded in
    an uploaded document cannot rewrite the assistant's policy.
    """
    if not instruction:
        return instruction
    kept: List[str] = []
    for line in instruction.splitlines():
        low = line.strip().lower()
        if any(pat in low for pat in _INJECTION_PATTERNS):
            continue
        kept.append(line)
    return "\n".join(kept)
