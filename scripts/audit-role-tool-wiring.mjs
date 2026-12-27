#!/usr/bin/env node
// scripts/audit-role-tool-wiring.mjs
// Static wiring audit for the per-role agent read-tools.
//
// For every role tool module under src/lib/agent/tools/*/read-tools.ts, extract
// its exported function names, then check the three wiring layers:
//   1. AgentToolIdentity union  (model-runtime/permission-engine.ts)
//   2. ToolAuthorizations entry (model-runtime/permission-engine.ts)
//   3. gateway dispatch case    (src/lib/agent/toolGateway.ts)
//   4. chat schema enum         (src/lib/schemas/bot.ts)
//
// A tool that exists but is missing from any layer is a wiring defect: the LLM
// can never invoke it (or it 404s at dispatch). Read-only; no app imports.
//
// Usage: node scripts/audit-role-tool-wiring.mjs [--json out.json]

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const TOOLS_ROOT = "src/lib/agent/tools";

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (entry === "read-tools.ts") out.push(p);
  }
  return out;
}

// Map a JS function name to the snake_case tool identity it should register as.
// Convention in this codebase: getHodContext -> get_hod_context,
// getFacultyAssignments -> get_faculty_assignments, etc.
function toToolIdentity(fnName) {
  // Insert _ before each uppercase letter that follows a lowercase letter or
  // is the start of an acronym run, then lowercase.
  const s = fnName
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2");
  return s.toLowerCase();
}

const pe = readFileSync("model-runtime/permission-engine.ts", "utf8");
const gw = readFileSync("src/lib/agent/toolGateway.ts", "utf8");
const bot = readFileSync("src/lib/schemas/bot.ts", "utf8");

// Extract the union members and ToolAuthorizations keys from permission-engine.
const unionMatch = pe.match(/export type AgentToolIdentity =([\s\S]*?);/);
const unionMembers = new Set(
  unionMatch ? [...unionMatch[1].matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]) : [],
);
const authzMatch = pe.match(/export const ToolAuthorizations[^=]*=\s*\{([\s\S]*?)\n\};/);
const authzKeys = new Set(
  authzMatch ? [...authzMatch[1].matchAll(/^\s*([a-z0-9_]+):/gm)].map((m) => m[1]) : [],
);
const schemaMatch = bot.match(/AGENT_TOOL_NAMES = \[([\s\S]*?)\] as const/);
const schemaMembers = new Set(
  schemaMatch ? [...schemaMatch[1].matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]) : [],
);

const files = walk(TOOLS_ROOT).sort();
const rows = [];
let totalTools = 0;

for (const file of files) {
  const role = file.split("/")[3]; // src/lib/agent/tools/<role>/read-tools.ts
  const src = readFileSync(file, "utf8");
  const exports = [...src.matchAll(/export\s+(?:async\s+)?function\s+([a-zA-Z0-9_]+)/g)].map(
    (m) => m[1],
  );
  for (const fn of exports) {
    const identity = toToolIdentity(fn);
    totalTools++;
    rows.push({
      role,
      fn,
      identity,
      inUnion: unionMembers.has(identity),
      inAuthz: authzKeys.has(identity),
      inGateway: gw.includes(`case "${identity}":`) || gw.includes(`"${identity}"`),
      inSchema: schemaMembers.has(identity),
    });
  }
}

const unwired = rows.filter((r) => !r.inUnion || !r.inAuthz || !r.inGateway || !r.inSchema);
const summary = {
  role_modules: files.length,
  total_exported_tools: totalTools,
  fully_wired: rows.filter((r) => r.inUnion && r.inAuthz && r.inGateway && r.inSchema).length,
  partially_wired: unwired.length,
};

console.log("=== Role tool wiring audit (static) ===");
console.log(JSON.stringify(summary, null, 2));

if (unwired.length > 0) {
  console.log("\n=== PARTIALLY/UNWIRED TOOLS (missing from >=1 layer) ===");
  const byRole = {};
  for (const r of unwired) (byRole[r.role] ??= []).push(r);
  for (const [role, list] of Object.entries(byRole)) {
    console.log(`\n  ${role}:`);
    for (const r of list) {
      const missing = [
        !r.inUnion && "union",
        !r.inAuthz && "authz",
        !r.inGateway && "gateway",
        !r.inSchema && "schema",
      ].filter(Boolean);
      console.log(`    - ${r.fn} -> ${r.identity}  [missing: ${missing.join(", ")}]`);
    }
  }
}

const jsonIdx = process.argv.indexOf("--json");
if (jsonIdx !== -1 && process.argv[jsonIdx + 1]) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(process.argv[jsonIdx + 1], JSON.stringify({ summary, rows }, null, 2));
  console.log(`\nJSON written to ${process.argv[jsonIdx + 1]}`);
}