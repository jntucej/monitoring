# On-Demand Resource Policy (2026-12-15)

## Core principle
> No model, no engine, no service holds resources while there is no demand.
> Idle = zero resident inference processes.

## 1. Ollama (host LLM daemon)

| Setting | Value | Where |
|---|---|---|
| `OLLAMA_KEEP_ALIVE` | `0` (unload after every request) | `systemd drop-in: memory-cap.conf` + `override.conf` |
| `OLLAMA_MAX_LOADED_MODELS` | `1` | `memory-cap.conf` |
| `MemoryMax` | 3 GiB hard cgroup cap | `memory-cap.conf` |
| `MemoryHigh` | 2.7 GiB (throttle) | `memory-cap.conf` |

**Verified idle state (live):** `/api/ps` → **no resident models**, Ollama daemon
RSS ≈ 28 MB (process skeleton only; no weights in RAM).

### How residency is controlled
- A request with **no** `keep_alive` field unloads the model immediately after
  the response (global `KEEP_ALIVE=0`).
- A request under an **active model lease** (document pipeline, conversation
  session) carries an explicit finite `keep_alive` (e.g. 120–300 s) so the model
  stays warm only for the duration of that job, then unloads.
- `model-runtime/index.ts` → `OllamaBackend.stop()` issues a no-op
  `/api/generate` with `keep_alive: 0` to force an immediate unload on
  idle-stop, error, or cancellation.
- **No preload at service start.** Nothing is loaded on boot.

## 2. PaddleOCR (PP-OCRv5/v6 Tiny) — M2 OCR

- Runs inside an **isolated venv** at `/opt/venvs/paddle`
  (`paddlepaddle 3.3.1`, `paddleocr 3.8.0`).
- Launched **per OCR burst** by `model_runtime/ocr.py`; the Python sidecar
  process (and therefore all of Paddle's ~600 MB of dependencies) is
  **killed after each batch**. Zero Paddle processes between jobs (verified:
  `ps aux | grep paddle` → 0).
- No resident Paddle daemon, no long-lived inference server.

## 3. Model-runtime lifecycle (`model-runtime/manager.ts`)

State machine: `STOPPED → STARTING → READY → BUSY → IDLE → STOPPED`

- **Lazy load**: a model worker starts only when the first job for it arrives.
- **Idle-stop**: after the configured idle window elapses with no in-flight
  work, the worker is stopped and the model is unloaded.
- **Serialized doc pipeline** (`AI_SERIALIZED_DOC=true`, default): M2 is
  released before M3 loads, so the two never co-resident in RAM.
- **Concurrency = 1** (AUTOPILOT `AI_MAX_CONCURRENCY=1`) preserved — no
  ADR change made.
- **Failure/cancellation cleanup**: M2 and M3 leases are released in `try/finally`
  blocks in `model-runtime/index.ts`; an abandoned or failed job cannot hold a
  model resident.

## 4. Idle-stop timers (defaults, from `model-runtime/config.ts`)

| Worker | Idle-stop | Notes |
|---|---|---|
| M1 (qwen3:0.6b) | 10 min (`AI_M1_IDLE_STOP_MS=600_000`) | Kept warm for interactive use; longer than M2/M3 |
| M2 (OCR sidecar) | process killed after each burst | No idle timer — the process doesn't exist between jobs |
| M3 (qwen3:1.7b) | resource-manager pressure-aware (45–90 s) | Heavier; released sooner under RAM pressure |

## 5. What this means operationally

- **Zero inference cost when idle.** Ollama daemon: ~28 MB. Paddle: 0 MB.
- **Cold-start cost on first use** (measured 2026-12-15):
  - qwen3:0.6b → **1.98 s** (523 MB)
  - qwen3:1.7b → **4.04 s** (1.4 GB)
- **Under an active lease**, subsequent requests run warm (measured 79–80 ms
  per call vs 1,383 ms cold).
- **After lease expiry or explicit `stopWorker`**, `/api/ps` returns to
  "no resident models" and Ollama RSS drops back to ~28 MB.

## 6. Protected boundary (unchanged)
- Gate Monitor services: no migrations, no restarts, no resource changes.
- AUTOPILOT: concurrency=1, frozen architecture, ADR decisions intact.
