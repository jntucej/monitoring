#!/usr/bin/env bash
# scripts/clean-build-cache.sh
# Remove incremental/standalone build caches so the next `next build`
# and Docker build start fresh. Safe: only touches generated artifacts,
# never source. Run before every build/deploy cycle to keep build times
# deterministic and catch stale-chunk bugs.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo ">> Cleaning build caches in ${ROOT}"

# Next.js incremental cache
rm -rf "${ROOT}/.next/cache"
echo "   .next/cache removed"

# Standalone output (regenerated on every next build in production mode)
rm -rf "${ROOT}/.next/standalone"
echo "   .next/standalone removed"

# Whole .next build output (optional heavy clean — only when forced)
if [[ "${1:-}" == "--full" ]]; then
  rm -rf "${ROOT}/.next"
  echo "   .next removed (full clean)"
fi

# TypeScript incremental info
rm -f "${ROOT}/tsconfig.tsbuildinfo"
echo "   tsconfig.tsbuildinfo removed"

# Docker layer cache hint: if built on a Docker host, prune build cache
if command -v docker >/dev/null 2>&1; then
  if docker buildx prune -f >/dev/null 2>&1; then
    echo "   docker build cache pruned"
  else
    echo "   (docker build cache prune skipped — not a build host)"
  fi
fi

echo ">> Done. Run 'npm run build' or 'docker compose build web' next."
