# Model Discovery Report

Generated: 2026-11-28 (IST)
Runtime: Ollama on `192.168.1.146:11434` (systemd service, cgroup cap 2.6G high / 3G max)
Discovery method: `GET /api/tags` (no secrets, credentials or private configuration exposed)

## Discovered Local Models

| Model | Family | Params | Quant | File Size | Context | Embedding | Runtime | Capabilities |
|---|---|---|---|---|---|---|---|---|
| `qwen3:0.6b` | qwen3 | 751.63M | Q4_K_M | 522,653,767 B (~523 MB) | 40,960 | 1024 | Ollama | completion, tools, thinking |
| `qwen2.5:3b` | qwen2 | 3.1B | Q4_K_M | 1,929,912,432 B (~1.93 GB) | 32,768 | 2048 | Ollama | completion, tools |
| `gemma3:270m` | gemma3 | 268.10M | Q8_0 | 291,554,930 B (~291 MB) | 32,768 | 640 | Ollama | completion |
| `qwen3:1.7b` | qwen3 | 2.0B | Q4_K_M | 1,359,293,444 B (~1.36 GB) | 40,960 | 2048 | Ollama | completion, tools, thinking |
| `deepseek-r1:1.5b` | qwen2 (DeepSeek distill) | 1.8B | Q4_K_M | 1,117,322,768 B (~1.12 GB) | 131,072 | 1536 | Ollama | tools, thinking, completion |

## Other Installed Runtimes

- No Hugging Face model caches or llama.cpp binaries were found. Ollama is the only active local inference runtime. No external model gateway is used.

## Memory Footprint (measured via systemd)

Ollama service baseline: 12.6 MiB idle. Under inference, model weights occupy ~file size in RAM, bounded by the cgroup `MemoryHigh=2.6G / MemoryMax=3G`. With ~4.9 GiB host RAM available, models up to ~2 GB file size are safe; loading multiple models simultaneously is prohibited.
