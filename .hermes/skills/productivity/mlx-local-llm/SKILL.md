---
name: mlx-local-llm
description: Run local LLMs on macOS via MLX.
version: 1.0.0
---

# MLX Local LLM on macOS

Run LLMs locally on Apple Silicon via MLX (Metal). This skill covers setup, running models, and the pitfalls that cost time.

## Prerequisites

- macOS with Apple Silicon (M1+)
- Python 3.10+ (system `python3` on macOS is often 3.9 — check; use `python3.12` or Homebrew's Python)
- Hugging Face account (only for gated models)

## Setup

```bash
# Create venv with a modern Python (NOT system python3)
python3.12 -m venv ~/.mlx/venv
source ~/.mlx/venv/bin/activate
pip install mlx-lm
```

The package name is `mlx-lm` but the CLI commands use underscores: `mlx_lm.chat`, `mlx_lm.server`, `mlx_lm.generate`. There is no `mlx_lm.list` top-level command — list cached models with `du -sh`/`find` (see "Verify model weights") or the wrapper script's `list` subcommand.

To read a model's context window (max position) without loading weights, parse its cached `config.json`:

```bash
python3 -c "import json;print(json.load(open('<snapshot>/config.json'))['max_position_embeddings'])"
```

`--max-tokens` caps NEW output tokens; the model's `max_position_embeddings` is the total context limit.

## Verify model weights exist before running

**Pitfall: HF cache presence ≠ weights presence.**
Hugging Face metadata downloads (config.json, tokenizer, etc.) are tiny (<200K). Actual model weights are gigabytes.

```bash
# Check: du -sh on the repo dir — if < 500K, weights are NOT downloaded
du -sh ~/.cache/huggingface/hub/models--<org>--<name>/

# Or count large files in blobs:
find ~/.cache/huggingface/hub/models--<org>--<name>/blobs/ -type f -size +100M | wc -l
# 0 large files = no weights, only metadata
```

If weights are missing, either: (a) re-download via `hf download <org>/<name>` (use `hf`, not the deprecated `huggingface-cli`), or (b) switch to an ungated model that's already fully cached.

## Running a model

All three modes share the same `--model` argument (path or HF repo name):

```bash
# Interactive chat (requires a TTY — will crash with EOFError in background terminal mode)
mlx_lm.chat --model <model> --max-tokens 4096

# OpenAI-compatible HTTP server (background-safe)
mlx_lm.server --model <model> --port 8080
# Test: curl http://localhost:8080/v1/models

# One-shot generation (no TTY needed)
mlx_lm.generate --model <model> --prompt "Hello" --max-tokens 1024
```

### Context window / max tokens

`--max-tokens N` caps NEW output tokens per response. The total context window is a property of the model config (`max_position_embeddings` in the cached `config.json`), not a CLI flag — read it without loading weights (see Setup section).

Do NOT assume a small context: `mlx-community/Llama-3.2-3B-Instruct-4bit` reports `max_position_embeddings: 131072` (128K), not 8K. The real ceiling on a 16 GB Mac is KV-cache RAM, not the flag. **KV-cache RAM scales with *actual* generated tokens, not the `--max-tokens` cap — the flag alone costs almost nothing.** Measured on a 3B 4-bit model on 16 GB: ~3.0 GB peak at 8K actual output, ~4.5–5.2 GB at 48K output, so 48K lands right around a 5 GB budget. When the user asks for a specific memory ceiling, pick the max-output value that stays under it and tell them the number (e.g. `--max-tokens 49152` for ~5 GB, not 32768 for ~3.5 GB).

### Ungated models (no HF login needed)

```bash
# Llama 3.2 3B (~1.8 GB, fast)
mlx_lm.chat --model mlx-community/Llama-3.2-3B-Instruct-4bit

# Qwen3 4B (~2.5 GB)
mlx_lm.chat --model mlx-community/Qwen3-4B-4bit
```

### Gated models (require HF token)

If the model is gated, `--model <org>/<name>` will fail with 401 Unauthorized when it tries to fetch metadata.

**Workaround:** use the local snapshot path directly (bypasses HF API entirely):

```bash
# Find the snapshot path:
ls ~/.cache/huggingface/hub/models--<org>--<name>/snapshots/
# e.g. 3b14cf5fbce634ba9d04f0ca15f3e6b5d24c2b7b

mlx_lm.chat --model ~/.cache/huggingface/hub/models--<org>--<name>/snapshots/<hash>
```

This only works if weights were actually downloaded. For gated models with weights present, this path is the reliable way to run them.

To download a gated model's weights:

```bash
hf auth login          # interactive, paste token; must run in a TTY
hf download <org>/<name>
# OR: HF_TOKEN=hf_xxx hf download <org>/<name>   (non-interactive)
```

`huggingface-cli` is deprecated in recent releases — it warns and exits without downloading. Always use `hf`.

## Benchmarking / stress testing

When the user wants performance numbers (tokens/sec, peak memory, latency across prompt lengths), drive `mlx_lm.generate` in a loop and parse its `--verbose true` report. Full bash script in `references/stress-test.md`.

Key mechanics that cost time:
- **`--verbose true` is a FLAG, not `--verbose` alone.** `mlx_lm.generate --verbose` errors with "expected one argument". The report lines are `Prompt: <n> tokens, <f> tokens-per-sec`, `Generation: <n> tokens, <f> tokens-per-sec`, `Peak memory: <f> GB`.
- **Prompt-line grep:** extract the count with `grep -oE 'Prompt: [0-9]+'` then `grep -oE '[0-9]+'` — the line starts with the literal `Prompt:` label, so `^`-anchored digit grep returns nothing.
- **Timing on macOS:** `date +%s%3N` is not supported (the `3N` breaks arithmetic). Use `python3 -c 'import time;print(int(time.time()*1000))'` for ms timestamps.
- **Warm-cache runs:** back-to-back generations are faster than a cold first run (model already loaded); report both separately.

Expected ballpark on M-series with a 3B 4-bit model: ~80-90 t/s generation, and generation speed is roughly flat across prompt lengths. Peak memory scales with *actual* output tokens (~2.0-2.4 GB for short replies, ~3.0 GB at 8K out, ~5 GB at 48K out), not with the `--max-tokens` flag itself. A full 32K-output run takes ~6-7 min; a forced 48K run ~10-13 min.

## TTY pitfall

`mlx_lm.chat` calls `input()` and crashes with `EOFError` when stdin is not a TTY (i.e. when launched from a background terminal tool). This is not a bug in MLX — it's the expected behavior for an interactive CLI in a non-interactive environment.

**Rule:** run `mlx_lm.chat` in a foreground/interactive terminal. Use `mlx_lm.server` (background-safe) or `mlx_lm.generate` (non-interactive) when working through agent tool calls.

## Wrapper script pattern

For repeated use, a single bash script with subcommands is faster than re-typing `source venv && mlx_lm.<cmd>`. Keep it at `~/Desktop/scripts/mlx-run.sh` (or equivalent) and make it self-contained:

- `chat` (default if no command), `server`, `generate`, `list`, `download <repo>`, `help`
- `--model` flag: accepts either a full snapshot path or an HF repo name like `mlx-community/Llama-3.2-3B-Instruct-4bit`; resolve to the local cache path via the naming convention below
- `--max-tokens`, `--temp`, `--port`, `--host` flags
- `list` should flag models as `[ready]` vs `[metadata only]` by checking for `*.safetensors` files >50M in the snapshot dir (use `find -L` — see wrapper-script.md for why)
- `download` calls `hf download <repo>` after activating the venv (`hf`, not the deprecated `huggingface-cli`)
- Auto-detect: if no `--model` and no `MODEL` env var, pick the largest model dir that has actual weights

See `references/wrapper-script.md` for the full script.

### One-click launcher pattern

A second script (`~/Desktop/quick-start.sh`) chains: venv check → model download if missing → interactive menu (chat / server / stress test / benchmark / list / download). The user types one command or double-clicks in Finder. This avoids re-activating the venv and re-resolving model paths on every invocation. The menu is a simple `read -rp` loop; each choice `exec`s the right binary. Keep the launcher and the wrapper script in the same directory so relative paths work. See `references/quick-start.sh.md` for the full implementation.

## GUI companion: macMLX

For a visual interface (model browser, chat UI, GPU/RAM monitor, built-in API server), install macMLX (native Swift app). See `references/macmlx-gui.md` for install, model-directory config, and coexistence notes with the CLI.

## HF cache path resolution

Hugging Face converts repo names to local dir names by replacing `/` with `--`:

```
org/name  →  ~/.cache/huggingface/hub/models--org--name/
snapshot hash is in  models--org--name/snapshots/<hash>/
```

To resolve an HF repo name to a local path in bash:

```bash
hf_cache="${HF_HUB}/models--${MODEL//\//--}"   # slashes become dashes
```

This is needed when the user passes `--model mlx-community/Llama-3.2-3B-Instruct-4bit` — the cache dir is `models--mlx-community--Llama-3.2-3B-Instruct-4bit`, not the literal path.

## Bash pitfall: `set -euo pipefail` + `ls` on missing dir

Under `set -o pipefail`, `ls /nonexistent/ 2>/dev/null | head -1` returns non-zero (the `ls` exit code propagates through the pipe), and `set -e` kills the script even though `2>/dev/null` suppressed the message. The `|| true` must come AFTER the whole pipeline:

```bash
# WRONG — dies under set -euo pipefail
snap=$(ls "${dir}/snapshots/" 2>/dev/null | head -1)

# RIGHT
snap=$(ls "${dir}/snapshots/" 2>/dev/null | head -1) || true
```

This bit when writing the `list` and `find_local_model` functions in the wrapper script. Any loop that iterates over HF cache dirs must handle repos that have `refs/` but no `snapshots/` directory (incomplete downloads).

## Choosing a model

| Size | Model | Best for |
|------|-------|----------|
| ~1.8 GB | `mlx-community/Llama-3.2-3B-Instruct-4bit` | Fast, general chat, low VRAM; 128K context |
| ~1.8 GB | `mlx-community/dolphin3.0-llama3.2-3B-4Bit` | Llama 3.2 3B fine-tune (Dolphin), reduced refusals; 128K context |
| ~2.5 GB | `mlx-community/Qwen3-4B-4bit` | Better reasoning than Llama 3B |
| ~5 GB | gated 9B models | Higher quality, needs more RAM |

For most users, Llama 3.2 3B is the default: fast enough on M1, good quality, no login required.

## Pitfalls

- **CLI name is `mlx_lm.*` (underscore), not `mlx-lm.*` (hyphen).** `which mlx-lm` will fail.
- **`python3` on macOS is often 3.9** — MLX requires 3.10+. Always check version before creating the venv.
- **`du -sh` on HF cache returning 0B or <100K means weights are missing.** The snapshot dir may exist with only symlinks to empty/incomplete blobs.
- **`huggingface-cli` is deprecated in recent `hf` releases.** It prints a warning and exits without downloading. Use the `hf` binary instead: `hf download <org>/<name>`, `hf auth login`. Both are installed by `pip install huggingface-hub` (pulled in by `mlx-lm`). Check `which hf` after activating the venv — if missing, run `pip install hf` inside the venv.
- **The venv must be activated before every `mlx_lm.*` call.** The binary lives at `~/.mlx/venv/bin/mlx_lm.chat`, not on PATH.
- **Under `set -euo pipefail`, `ls missing-dir/ 2>/dev/null | head -1` kills the script.** Pipefail propagates the non-zero exit of `ls`; append `|| true` after the whole pipeline.
- **HF cache dir naming: `org/name` → `models--org--name` (slashes become double-dashes).** When converting an HF repo name to a local cache path in bash, use `${MODEL//\//--}`.
- **Incomplete HF downloads leave `refs/` but no `snapshots/` dir.** Any loop iterating over `models--*/` must handle this case; don't assume `snapshots/` exists.
- **`find` without `-L` reports 0 weight files for fully-downloaded HF models.** HF stores model weights in a shared `blobs/` dir; `snapshots/<hash>/model.safetensors` is a symlink to `../../blobs/b8/<sha>`. `find "$path" -name "*.safetensors" -size +50M` follows only real files, not symlinks, so it returns 0 even when the model is fully present. Always use `find -L "$path"` to resolve symlinks before size-checking.
- **macMLX (Swift GUI) doesn't follow HF symlink chains reliably.** If macMLX's model browser shows "0 models" despite a full HF cache, copy the snapshot dir to a flat real-file directory (`cp -R "$SNAP"/. ~/mlx-models/<name>/`) and point macMLX's `modelDirectory` preference there. See `references/macmlx-gui.md`.
- **macMLX and `mlx-lm` CLI do not share loaded models.** Each loads its own copy into memory. Running both simultaneously doubles RAM usage. For a 3B 4-bit model on 16 GB, ~5-6 GB total is safe; close one if headroom is tight.
