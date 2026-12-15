# M1 — Embedding Model Selection (2026-12-15)

## Problem
`kb_chunks.embedding` and `knowledge_chunks.embedding` are `vector(1536)` (OpenAI text-embedding-3-small
dimension). No OpenAI access is available on this host (external gateway removed 2026-12-15).

## Candidate evaluation (pulled & dimension-tested on Ollama, live)

| Model | Dim | Ollama size | Result |
|---|---|---|---|
| `nomic-embed-text` | **768** (verified) | 274 MB | ✗ wrong dim |
| `bge-m3` | **1024** (verified) | 1.2 GB | ✓ chosen |
| `mxbai-1-large` | — | — | ✗ registry manifest not found |
| `jina-embeddings-v2-base` | — | — | ✗ registry manifest not found |

`bge-m3` was selected: it is the only pullable Ollama embedding model that covers
English + Indic languages (needed for Telugu/Tamil circulars and documents), and its
1024-dim output fits cleanly in the 3 GB Ollama cgroup cap alongside `qwen2.5:3b`
(`OLLAMA_MAX_LOADED_MODELS=1` + keep-alive 5m means they time-share the RAM budget).

## Consequences
1. **DB migration required** (not yet applied — requires authorization):
   `kb_chunks.embedding` and `knowledge_chunks.embedding` must change from `vector(1536)` to
   `vector(1024)`, and the 5 existing `kb_chunks` rows (5 `kb_documents`) must be re-embedded
   with `bge-m3`. Old 1536-dim vectors are incompatible and will error on `<=>` distance.
   The 5 existing KB rows are seed data — re-embedding them is the recovery path.
2. `.env` updated: `RAG_EMBEDDING_MODEL=bge-m3`, `RAG_EMBEDDING_DIM=1024`.
3. `src/lib/rag/config.ts` defaults updated to match.

## Verified working (live, 2026-12-15)
- `POST /v1/chat/completions` `qwen2.5:3b` → "PONG" ✓
- `POST /v1/embeddings` `bge-m3` → 1024-dim vector ✓
- Ollama reachable from host (127.0.0.1), LAN (192.168.1.36), and container gateway
  (172.21.0.1) after rebind to `0.0.0.0:11434` ✓
- UFW still restricts 11434 to source range 172.16.0.0/12 + tailscale0 (exposure bounded) ✓
