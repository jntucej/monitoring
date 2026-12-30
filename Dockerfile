FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund --prefer-offline || npm ci --legacy-peer-deps --no-audit --no-fund --prefer-offline

# Production-only dependencies for the runner stage. The builder stage uses
# the full tree above (needs devDeps for next build), but the runner ships
# only prod deps to avoid packaging jest/playwright/eslint/typescript.
FROM node:20-alpine AS prod-deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --no-audit --no-fund --prefer-offline || npm ci --omit=dev --legacy-peer-deps --no-audit --no-fund --prefer-offline

FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Pre-bundle model-runtime to CJS in the builder (has node_modules with zod/jose)
RUN npx esbuild model-runtime/index.ts \
    --bundle --format=cjs --platform=node \
    --external:pg --external:redis --external:bcrypt --external:bcryptjs \
    --outfile=model-runtime/dist/bundle.cjs --log-level=warning
ENV NEXT_TELEMETRY_DISABLED 1
ENV SKIP_ENV_VALIDATION 1
ENV DOCKER_BUILD=true
ARG NEXT_PUBLIC_WS_URL
ARG NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_WS_URL=$NEXT_PUBLIC_WS_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
# Regenerate the app-map from source so /sysadmin/app-map + InspectOverlay
# always reflect the current code (the committed .app-map.json is a fallback).
# TS checking happens locally; skip it in docker to avoid OOM in constrained VMs.
ENV NEXT_TELEMETRY_DISABLED 1
ENV SKIP_ENV_VALIDATION 1
ENV DOCKER_BUILD=true
# Cap Node's V8 heap for the heavy `next build` (1108 routes) so the build does
# not OOM-kill on memory-constrained VMs (colima default 4GB). Trade speed for
# a stable, smaller-heap build. Override with --build-arg NODE_MAX_HEAP_MB=...
ARG NODE_MAX_HEAP_MB=10240
ENV NODE_OPTIONS=--max-old-space-size=${NODE_MAX_HEAP_MB}
# Next 16 Turbopack pulls Node pg into Edge instrumentation and fails
# (Can't resolve dns/fs/net/tls). Webpack build is the production path.
# BUILD_NO_PERSIST_CACHE=1 disables webpack persistent cache (set in
# next.config.mjs when this env is present) to avoid the RangeError:
# "Invalid string length" on large builds.
ARG BUILD_NO_PERSIST_CACHE=1
ENV BUILD_NO_PERSIST_CACHE=${BUILD_NO_PERSIST_CACHE}
RUN npx tsx scripts/build-app-map.ts && npx next build --webpack

# Bundle the Node-only instrumentation boot checks into the standalone
# server output so the runtime import("./instrumentation-node-checks.js")
# in .next/server/instrumentation.js resolves.
#
# Why this is needed: src/instrumentation.ts imports the boot checks via a
# `/* webpackIgnore: true */` dynamic import (the only way to keep the edge
# build from tracing pg/fs/path/crypto and failing on "Can't resolve
# 'crypto'"). webpackIgnore means webpack does NOT emit the sibling into
# the standalone server dir, so Node's runtime import() would fail with
# "Cannot find module /app/.next/server/instrumentation-node-checks" —
# which is exactly the 500 the deployed af26f06be image was producing.
#
# The esbuild step below bundles instrumentation-node-checks.ts together
# with its transitive @/lib/* dependencies (schema-drift-guard,
# rls-posture-guard, postgres, err-msg) into a single CommonJS file.
# `pg` and the pg family are external (they live in the runner's pruned
# node_modules via the prod-deps stage). Node builtins (fs, path,
# crypto, url, net, tls, dns, module) resolve natively at runtime.
# The edge target is unaffected — this file only lands in
# .next/standalone/.next/server/, which is the Node-server output, and
# the edge build's own edge-instrumentation.js never imports it.
RUN npx esbuild src/instrumentation-node-checks.ts \
      --bundle \
      --platform=node \
      --format=cjs \
      --target=node20 \
      --external:pg \
      --external:pg-connection-string \
      --external:pgpass \
      --external:split2 \
      --external:bcryptjs \
      --alias:@=./src \
      --outfile=.next/standalone/.next/server/instrumentation-node-checks.js

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
# Issue #400: create a writable home dir for the nextjs user. Without it, some
# Node libs (bcrypt native, pg SSL cert lookup, npm cache) try to write to a
# non-existent $HOME and fail with EACCES in edge-case paths.
RUN adduser --system --uid 1001 --home /app nextjs

# Bundle the model-runtime workspace package into the standalone output.
# The Phase H pipeline lazy-imports "@model-runtime" at runtime; the
# standalone trace only bundles statically-imported modules, so the
# tsconfig `paths` alias target (./model-runtime/index.ts) must be
# copied into the runner image for `import("@model-runtime")` to resolve.
# Copy the model-runtime CJS bundle produced in the builder stage (which has
# full node_modules for zod/jose/pino). The runner's node_modules (prod-only)
# lacks those deps, so bundling must happen where all deps are present.
COPY --from=builder /app/model-runtime/dist/bundle.cjs /app/model-runtime/dist/bundle.cjs
# node_modules shim: `import("@model-runtime")` from the standalone server
# resolves through node_modules first.
RUN mkdir -p /app/node_modules/@model-runtime && \
  printf '{"name":"@model-runtime","main":"bundle.cjs"}\n' > /app/node_modules/@model-runtime/package.json && \
  ln -sf /app/model-runtime/dist/bundle.cjs /app/node_modules/@model-runtime/bundle.cjs
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# The generated application map (read by /api/dev/app-map + /sysadmin/app-map
# + InspectOverlay). Read-only reference data; regenerate via the build.
COPY --from=builder --chown=nextjs:nodejs /app/.app-map.json ./.app-map.json
# Prod-only deps for server.js (standalone output prunes node_modules;
# bcryptjs/pg must be resolvable at runtime). Prod deps exclude devDeps
# (jest, playwright, eslint, typescript) — ~hundreds of MB smaller.
COPY --from=prod-deps --chown=nextjs:nodejs /app/node_modules ./node_modules

# --- migrate support (migrate service runs scripts/migrate.ts) -----------
# The migrate one-shot service executes `npx tsx scripts/migrate.ts` inside
# this image. tsx is already a prod dependency, so it resolves in the
# runner. The script needs scripts/, database/ (migration SQL) and
# tsconfig.json; none of them were in the runner image before, so the
# migrate step could never find scripts/migrate.ts.
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
COPY --from=builder --chown=nextjs:nodejs /app/database ./database
COPY --from=builder --chown=nextjs:nodejs /app/tsconfig.json ./tsconfig.json

# Ensure cache/config/uploads dirs exist and are owned by nextjs before the USER switch
RUN mkdir -p /app/.cache /app/.config /app/data/uploads && chown -R nextjs:nodejs /app

USER nextjs

# Set HOME and XDG dirs so any library that writes to $HOME/.cache succeeds
ENV HOME=/app
ENV XDG_CACHE_HOME=/app/.cache
ENV XDG_CONFIG_HOME=/app/.config

EXPOSE 3000
ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

CMD ["node", "server.js"]

FROM node:20-alpine AS worker
WORKDIR /app
ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 --home /app nextjs

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# The auto-exec path (operator_actions.js -> apply-operator-action.sh) and
# the infra_snapshot_collector shell out to `bash`, `jq`, and `df`
# (--output=pcent, a GNU coreutils flag). node:20-alpine is BusyBox-only:
# no bash, no jq, no df --output. Without these the Tier-1 auto-actions
# silently fail and disk_free_pct is never captured (the forecaster's
# disk signal is blind). Add them to the worker image.
# C1: add psql (apply-operator-action.sh) + docker CLI (container restart /
# network inspect) so Tier-1 auto-actions run inside the worker image.
# BusyBox lacks GNU df, so coreutils is bundled under a virtual package.
RUN apk add --no-cache bash jq postgresql-client docker-cli \
    && apk add --no-cache --virtual .coreutils coreutils \
    && rm -rf /var/cache/apk/*

# COPY --chown=nextjs:nodejs tsconfig.json ./tsconfig.json
# COPY --chown=nextjs:nodejs worker ./worker
# COPY --chown=nextjs:nodejs scripts ./scripts
# COPY --chown=nextjs:nodejs src ./src

# C1: psql + docker CLI so apply-operator-action.sh and infra_snapshot_collector
# can exec `psql`/`docker` from inside the worker without a host-filesystem
# bind mount. docker socket is mounted read-only (restart / network inspect
# only; prune needs no host write).
# C4: use worker/package.json (slim dep set) instead of the full app tree —
# drops Next/React/three/recharts/remotion from the worker image.
COPY worker/package.json worker/package-lock.json* ./
RUN npm ci --omit=dev

COPY --chown=nextjs:nodejs worker ./worker
COPY --chown=nextjs:nodejs scripts ./scripts

RUN mkdir -p /app/.cache /app/.config && chown -R nextjs:nodejs /app

USER nextjs
ENV HOME=/app
ENV XDG_CACHE_HOME=/app/.cache
ENV XDG_CONFIG_HOME=/app/.config

# DR §7: the worker (nextjs user) writes status-last.json into the status_data
# volume every 60s so Caddy's static /status page can serve last-known-good
# when web is down. The status_data volume is chowned to nextjs:nextjs (1001)
# on first deploy via `docker run --rm -v compose_status_data:/s alpine chown -R 1001:1001 /s`.
CMD ["node", "worker/index.mjs"]

# Development: mount source code at runtime, run `next dev` for hot-reload.
# Source is NOT baked in - the host mounts ./src, ./public, ./scripts etc.
FROM node:20-alpine AS dev
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 --home /app nextjs
USER nextjs
ENV NODE_ENV development
ENV NEXT_TELEMETRY_DISABLED 1
CMD ["npx", "next", "dev", "-H", "0.0.0.0", "-p", "3000"]
