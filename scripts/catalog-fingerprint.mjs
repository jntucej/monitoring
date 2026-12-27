#!/usr/bin/env node
// scripts/catalog-fingerprint.mjs
// Gate 1 (Phase E §B): reproducible catalog fingerprint for traceability.
// Emits a JSON fingerprint tying the catalog to its source commit, generator
// version, counts, and the permission-engine revision. Regenerate after any
// route or engine change so artifacts are never silently mixed across versions.
//
// Usage: node scripts/catalog-fingerprint.mjs [--out docs/catalog-fingerprint.json]

import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const GENERATOR_VERSION = "2.0.0"; // bump when generate-agent-tool-catalog.mjs changes behavior

function git(cmd) {
  try { return execSync(`git ${cmd}`, { encoding: "utf8" }).trim(); }
 catch { return "unknown"; }
}

// Count routes + domains directly from the tree (independent of the generator,
// so the fingerprint is verifiable even if the generator is broken).
function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (entry === "route.ts" || entry === "route.tsx") out.push(p);
  }
  return out;
}

const routeFiles = walk("src/app/api");
const domains = new Set(
  routeFiles
    .map((f) => f.replace("src/app/api/", "").split("/")[0])
    .filter((d) => d && !d.startsWith(".")),
);

// Permission-engine revision: content hash of the file (stable across commits
// that don't touch it; changes when the engine changes).
const peSrc = readFileSync("model-runtime/permission-engine.ts");
const peHash = git(`hash-object model-runtime/permission-engine.ts`) || "unknown";

// Tool identity count from the engine.
const peText = readFileSync("model-runtime/permission-engine.ts", "utf8");
const idMatch = peText.match(/export type AgentToolIdentity =([\s\S]*?);/);
const toolCount = (idMatch?.[1].match(/"[a-z_]+"/g) || []).length;

const fingerprint = {
  catalog_version: "2.0.0",
  generator_version: GENERATOR_VERSION,
  source_commit: git("rev-parse HEAD"),
  source_commit_short: git("rev-parse --short HEAD"),
  generated_at: new Date().toISOString(),
  route_file_count: routeFiles.length,
  domain_count: domains.size,
  capability_identity_count: toolCount,
  permission_engine_blob: peHash,
  permission_engine_path: "model-runtime/permission-engine.ts",
  // The catalog generator's own summary (candidate/excluded split) is read from
  // the last generated artifact if present; otherwise null (regenerate first).
  note: "Counts here are computed directly from the tree; candidate/excluded split lives in docs/agent-tool-catalog.md (regenerate with scripts/generate-agent-tool-catalog.mjs).",
};

const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : "docs/catalog-fingerprint.json";
writeFileSync(out, JSON.stringify(fingerprint, null, 2));
console.log(JSON.stringify(fingerprint, null, 2));
console.log("\nwritten to", out);