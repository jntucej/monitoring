# Document Intelligence — Baseline & Minimal Upgrade Plan (2026-12-15)

Status: **assessment complete, zero production changes made** (no installs, no DB writes,
no restarts, no model pulls beyond what already existed).

## 1. Hardware fact (answers the open question)
The box is **NOT** the frozen 8 GB CPU-only server from the ADR. Current state:

| Fact | Value |
|---|---|
| CPU | i7-12700, 20 threads |
| RAM | **15 GiB total, ~10 GiB available** (4.9 GiB in use, 3.7 GiB in swap) |
| Disk | 724 GB NVMe, 566 GB free |
| OS | Debian 13.7, CPU-only |
| Ollama | v0.35.1, host service, `qwen3:0.6b` + `qwen3:1.7b` already installed and served |

The 8 GB threshold constants in `model-runtime/resource-manager.ts`
("known 8 GB box", `criticalEvictFreeMb: 1024`) are stale; pressure tiers should be
re-baselined to 15 GiB before the memory-eviction logic is trusted.

## 2. What already exists (do not redesign this)
`/root/monitoring/model-runtime/` already implements the exact architecture the task asks for:

- **Lifecycle** (`manager.ts`): STOPPED→STARTING→READY→BUSY→IDLE→STOPPED, lazy load,
  idle-stop timers, restart-after-failure, `docPipeline()` that releases M2 before M3
  (`serializedDoc`).
- **Resource manager** (`resource-manager.ts`): memory-pressure tiers, M2/M3
  single-owner leases, P0–P3 priorities, admission control, SaaS-protection eviction.
- **M2 OCR** (`ocr/index.ts` + `model_runtime/ocr.py`): Python sidecar spawned per burst,
  killed after — **zero resident OCR process**, already matching requirement #9.
- **M1** = qwen3:0.6b intent router (Ollama, `format:"json"`, schema-validated).
- **M3** = qwen3:1.7b extraction (`document-intelligence/index.ts`): strict schema,
  one retry, never authorizes consequential actions (frozen architecture §2).
- **Concurrency = 1** preserved (`AI_MAX_CONCURRENCY=1` default; leases + `serializedDoc`).

## 3. Baseline measurements (live, this host)
| Metric | Value |
|---|---|
| PyMuPDF text extraction (2-page PDF) | 1 ms |
| Render p2 @200 dpi | 37 ms, 18 KB PNG |
| Tesseract 5.5.0 on that page | correct text, rc=0, `eng` only installed |
| Ollama cold start `qwen3:0.6b` | **1.98 s** (523 MB) |
| Ollama cold start `qwen3:1.7b` | **4.04 s** (1.4 GB) |
| Idle Ollama memory (5 models registered) | negligible until first call |

## 4. Gap analysis — what's actually missing
| Gap | Severity | Fix |
|---|---|---|
| **PaddleOCR never installed**; `ocr.py` always falls through to Tesseract despite claiming a paddle path | HIGH | Install paddleocr + PP-OCRv6 Tiny in a **separate venv** (see §5), wire into `ocr.py` engine selection |
| **No Telugu/Hindi** anywhere: Tesseract has `eng`+`osd` only; Paddle config hardcodes `lang="ch"`; `--lang` arg is parsed but never forwarded to Tesseract | HIGH | Install `tesseract-ocr-te` `tesseract-ocr-hi` tessdata; map `--lang` → Tesseract `-l` and Paddle `lang` param |
| `ocr.py` Paddle block hardcodes `PP-OCRv5` + `lang="ch"` even when Paddle *is* available | MED | Switch to PP-OCRv6 Tiny, respect `--lang` |
| 200 dpi hardcode in `_render_pdf_pages` (no `--dpi`) | LOW | Make dpi a parameter (default 200; 150 for drafts, 300 only on retry) |
| Resource-manager 8 GB constants stale vs 15 GiB host | MED | Re-baseline `classifyMemory` tiers to observed 15 GiB |
| No per-engine resource measurement (peak RSS / CPU time / cold-start) | MED | Add measurement wrapper (§6) before and after each install — do NOT benchmark blindly |
| No OCR quality ground truth on institutional docs (CER benchmark absent) | HIGH | Build the small reproducible dataset (§7) — Telugu/Hindi institutional samples are the real acceptance gate |
| Ollama `keep_alive` policy not set in compose | LOW | Set `keep_alive` to idle-stop values matching `AI_M1_IDLE_STOP_MS` / `AI_IDLE_STOP_MS` so Ollama actually unloads after release |

## 5. Dependency plan (exact, minimal, none of it executed)
```
# Host (system) — approval required:
apt install tesseract-ocr-te tesseract-ocr-hi          # ~20 MB total
pipx venv /opt/venvs/paddle && pip install --python /opt/venvs/paddle/bin/python \
    paddlepaddle paddleocr[cpu]                        # PP-OCRv6 Tiny: detect 0.43 M params, ~50 MB RAM
# PyMuPDF already present (host, 85 MB peak — leave as-is)
# OCRmyPDF: NOT installed; evaluate only if searchable-PDF output is actually
# requested (adds tesseract binding anyway) — do not install speculatively.
```
- Paddle in its own venv so the 15 GiB host (not the worker container) controls RAM;
  sidecar runs it per-burst → no resident Paddle process (same model as today).
- **Qwen2.5 0.5B baseline: skip** — qwen3:0.6b already serves M1 with measured 1.98 s
  cold start; pulling a third model adds no capability, only registry/ops surface.
  LFM2.5 230M / Granite 4.0 350M: skip — experimental, no institutional-doc evidence.
- **Surya: skip for now** — heavier, different license (see §8), no current need
  (OCRmyPDF/Tesseract cover layout; Paddle covers detection).

## 6. On-demand lifecycle — keep, not rebuild
Existing `ModelManager` + `AiResourceManager` already enforce:
1. inspect before OCR (`hasUsableTextLayer`, PyMuPDF path)
2. text-layer extraction without LLM ✓ (implemented)
3. OCR only image pages ✓ (implemented; per-page skip when text ≥ 80 chars)
4. deterministic extraction + schema validation before M3 ✓
5. smallest model first, 1.7B escalation only ✓ (M1→M3 split already exists)
6. release after processing ✓ (idle-stop + `stopWorker`)
7. job persistence ✓ (autopilot DB + `autopilot_outbox_relay` job)

Only additions: per-engine RSS/CPU measurement wrapper + Ollama `keep_alive` alignment.

## 7. Reproducible test dataset + evaluation script (to be built, not yet)
Directory: `eval/dataset/` (repo-local, versioned)
- 10 digitally-generated PDFs (circulars, orders, forms — PyMuPDF text layer)
- 10 low-res scanned (150 dpi JPEG→PDF)
- 5 multi-column, 5 tables/forms
- 5 Telugu, 5 Hindi, 5 mixed
- 3 photographed (phone capture, slight skew)

Metrics per the task: peak RSS (sidecar wrapper via `resource.getrusage`), CPU
time, cold-start latency, CER vs. ground-truth text (per engine: tesseract-eng/te/hi,
paddle-tiny, per language), table-extraction accuracy, model load/unload delta
(`ollama ps` before/after), structured-field accuracy (M1/M3 JSON schema pass rate).

## 8. License / commercial-use review
| Component | License | Verdict |
|---|---|---|
| Tesseract + tessdata (eng/te/hi) | Apache-2.0 / AGPL (engine) | Fine for internal institutional use; no redistribution trigger |
| OCRmyPDF | AGPL-3.0 | OK internal-only; if ever distributed, copyleft applies |
| PyMuPDF | AGPL-3.0 (with commercial option) | Already in use; internal use is safe |
| PaddleOCR / PaddlePaddle | Apache-2.0 | Clean |
| PP-OCRv6 Tiny models | Apache-2.0 | Clean |
| Qwen3 0.6B / 1.7B (Ollama) | Apache-2.0 | Clean |
| bge-m3 | MIT | Clean |
| Surya (deferred) | custom, check before any adoption | — |

No commercial-use blockers found for internal university use.

## 9. Exact next steps (each needs explicit approval)
1. `apt install tesseract-ocr-te tesseract-ocr-hi` (≈20 MB, no service restart)
2. Create `/opt/venvs/paddle` + `pip install paddlepaddle paddleocr` (≈600 MB disk)
3. Patch `model_runtime/ocr.py`: honor `--lang` (Tesseract `-l` + Paddle `lang`), switch
   Paddle block to PP-OCRv6 Tiny, add `--dpi` param, add peak-RSS/CPU-time reporting to JSON
4. Set Ollama `keep_alive` (compose `.env`) to match AI idle-stop values
5. Re-baseline `resource-manager.ts` 8 GB constants to 15 GiB (dev-branch PR)
6. Build `eval/dataset/` + run the measurement script; report before any deployment

**Nothing in 1–6 is a production change until you approve each step.**
