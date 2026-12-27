#!/usr/bin/env node
// scripts/generate-agent-tool-catalog.mjs
// Generate a MACHINE-READABLE catalog of every API endpoint as a candidate
// agent tool, for designing the agent tool-calling layer.
//
// For each src/app/api/**/route.ts:
//   - HTTP methods exported
//   - guard(s) + effective role gate (explicit requiredRole, or the
//     /api/admin/* + /api/sysadmin/* framework default)
//   - derived tool name  <domain>.<verb>_<resource>
//   - risk class         read | write | dangerous
//   - capability         agent.read | agent.propose | agent.write (by method)
//
// Output: JSON (machine) + Markdown (human design doc).
// Read-only static analysis; never imports app code or touches a DB.
//
// Usage: node scripts/generate-agent-tool-catalog.mjs [--json out.json] [--md out.md]

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const API_ROOT = "src/app/api";
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

// Methods that mutate. Anything not GET is a write.
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Path segments that mark a route as an agent-inappropriate surface even if
// technically callable (auth flows, internal plumbing, webhooks, sse streams).
const EXCLUDED_SEGMENTS = new Set([
  "auth", "login", "logout", "session", "sessions", "callback", "csrf",
  "health", "metrics", "status", "webhooks", "sse", "stream", "events",
  "mfa", "otp", "password", "reset", "verify-email", "register",
]);

// CEJOS system-internal surfaces: our own machinery, not agent-facing.
// Guarded by system mechanisms (cron secret, device token, mobile token,
// bearer auth) rather than user-role guards. Excluded from the agent tool
// surface by design — they are infrastructure, not capabilities.
const SYSTEM_INTERNAL_PREFIXES = [
  "/api/cron/",        // scheduler jobs (requireCronAuth / CRON_SECRET)
  "/api/mcp",          // external MCP adapter (bearer + createAuthContext)
  "/api/mobile/",      // mobile app proxy (mobile tokens)
  "/api/ws",           // websocket
  "/api/dev/",         // dev-only surfaces
  "/api/telegram/",    // telegram webhook verification
  "/api/gate/device-push", // gate device push (device token)
  "/api/home/",        // home page live data (system)
  "/api/live-location/", // location sharing (system)
  "/api/operator/kiosk-session", // kiosk session bootstrap
];

function isSystemInternal(routePath) {
  return SYSTEM_INTERNAL_PREFIXES.some((p) => routePath.startsWith(p));
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (entry === "route.ts" || entry === "route.tsx") out.push(p);
  }
  return out;
}

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1");
}

function extractExports(src) {
  const results = [];
  for (const m of HTTP_METHODS) {
    const re = new RegExp(`export\\s+(?:async\\s+)?(?:const|let|var|function)\\s+${m}\\b`, "g");
    let match;
    while ((match = re.exec(src)) !== null) {
      const start = match.index;
      const afterEq = src.indexOf("=", start);
      const isConst = afterEq !== -1 && afterEq - start < match[0].length + 2 && /=/.test(src.slice(start, afterEq + 1));
      let end = src.length;
      if (isConst) {
        const parenStart = src.indexOf("(", afterEq);
        let depth = 0, closed = -1;
        for (let i = parenStart; i < src.length; i++) {
          if (src[i] === "(") depth++;
          else if (src[i] === ")") { depth--; if (depth === 0) { closed = i; break; } }
        }
        end = closed !== -1 ? closed : src.indexOf("\n", afterEq);
      } else {
        const next = src.indexOf("\nexport", start + match[0].length);
        end = next === -1 ? src.length : next;
      }
      results.push({ method: m, text: src.slice(start, end) });
    }
  }
  return results;
}

function analyzeGuards(text) {
  const guards = [];
  const guardRe = /withAuthorization|withApiChain|withAdminMutation|withMessMutation|withMutationGuard|withIamAuth|withIamMutation|requireRole|requirePermission/g;
  let g;
  while ((g = guardRe.exec(text)) !== null) guards.push(g[0]);

  const roleMatches = [...text.matchAll(/requiredRole\s*:\s*(\[[^\]]*\]|"[^"]+"|'[^']+'|[A-Za-z_.]+)/g)];
  const roles = new Set();
  for (const rm of roleMatches) {
    const raw = rm[1];
    if (raw.startsWith("[")) {
      raw.slice(1, -1).split(",").forEach((r) => { const t = r.trim().replace(/['"]/g, ""); if (t) roles.add(t); });
    } else if (raw.startsWith('"') || raw.startsWith("'")) roles.add(raw.slice(1, -1));
    else roles.add(raw);
  }
  const tierMap = {
    "TIER.ADMIN": ["admin", "sysadmin"], "TIER.SYSADMIN": ["sysadmin"],
    "TIER.OPERATOR": ["operator", "principal", "admin", "sysadmin"],
    "TIER.MESS_INCHARGE": ["mess_incharge", "principal", "admin", "sysadmin"],
  };
  for (const r of [...roles]) if (tierMap[r]) { tierMap[r].forEach((x) => roles.add(x)); roles.delete(r); }

  const hasRoleCheck = guards.some((x) => ["withAuthorization", "withApiChain", "withAdminMutation", "withMessMutation", "withMutationGuard", "withIamAuth", "withIamMutation", "requireRole", "requirePermission"].includes(x));
  const frameworkDefault = guards.includes("withAuthorization") && roles.size === 0;
  return { guards: [...new Set(guards)], explicitRoles: [...roles], frameworkDefault, hasRoleCheck };
}

// Derive a tool name from the route path: /api/admin/attendance/roster -> admin.attendance.get_roster
function deriveToolName(routePath, method) {
  const segs = routePath.split("/").filter(Boolean); // ["api","admin","attendance","roster"]
  // Drop leading "api"; keep the first domain segment.
  const withoutApi = segs[0] === "api" ? segs.slice(1) : segs;
  if (withoutApi.length === 0) return null;
  const domain = withoutApi[0];
  const rest = withoutApi.slice(1);
  // Normalize dynamic segments [id] / [id]/sub -> keep, mark as parameterized.
  const cleanRest = rest.map((s) => s.replace(/[\[\]]/g, "")).filter(Boolean);
  const verb = method === "GET" ? "get" : method === "POST" ? "create" : method === "PUT" ? "replace" : method === "PATCH" ? "update" : "delete";
  const resource = cleanRest.length ? cleanRest.join("_") : domain;
  const name = `${domain}.${verb}_${resource}`.replace(/[^a-z0-9_.]/g, "_");
  return { name, domain, resource, verb, parameterized: rest.some((s) => s.includes("[")) };
}

function classifyRisk(method, toolName) {
  if (WRITE_METHODS.has(method)) return "write";
  // Sensitive reads: anything touching security/credentials/audit/personal data.
  if (/security|password|audit|credential|token|session|lockdown|retention|compliance|backup|ldap|sso/.test(toolName)) return "sensitive_read";
  return "read";
}

function capabilityFor(method) {
  if (method === "GET") return "agent.read";
  if (method === "POST") return "agent.propose"; // creates are proposals until approved
  return "agent.write"; // PUT/PATCH/DELETE are direct writes
}

const files = walk(API_ROOT);
const tools = [];
const excluded = [];

for (const file of files) {
  const src = stripComments(readFileSync(file, "utf-8"));
  const rel = relative(".", file);
  const routePath = "/api/" + rel.replace("src/app/api/", "").replace(/\/route\.tsx?$/, "");
  const segs = routePath.split("/").filter(Boolean);
  const isExcluded = segs.some((s) => EXCLUDED_SEGMENTS.has(s)) || isSystemInternal(routePath);

  const exports = extractExports(src);
  for (const { method, text } of exports) {
    const a = analyzeGuards(text);
    const derived = deriveToolName(routePath, method);
    const entry = {
      route: routePath,
      method,
      file: rel,
      guards: a.guards,
      explicitRoles: a.explicitRoles,
      frameworkDefaultAdmin: a.frameworkDefault,
      roleChecked: a.hasRoleCheck,
      toolName: derived?.name ?? null,
      domain: derived?.domain ?? null,
      parameterized: derived?.parameterized ?? false,
      risk: classifyRisk(method, derived?.name ?? routePath),
      capability: capabilityFor(method),
      excluded: isExcluded,
    };
    if (isExcluded) excluded.push(entry);
    else tools.push(entry);
  }
}

tools.sort((x, y) => (x.toolName || "").localeCompare(y.toolName || "") || x.method.localeCompare(y.method));

const byDomain = {};
for (const t of tools) (byDomain[t.domain] ||= []).push(t);

const summary = {
  route_files: files.length,
  candidate_tools: tools.length,
  excluded_plumbing: excluded.length,
  by_risk: tools.reduce((acc, t) => ((acc[t.risk] = (acc[t.risk] || 0) + 1), acc), {}),
  by_capability: tools.reduce((acc, t) => ((acc[t.capability] = (acc[t.capability] || 0) + 1), acc), {}),
  domains: Object.keys(byDomain).length,
};

const jsonOut = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
const mdOut = process.argv.includes("--md") ? process.argv[process.argv.indexOf("--md") + 1] : null;

if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ summary, tools, excluded }, null, 2));

if (mdOut) {
  let md = "# CEJOS Agent Tool Catalog (endpoint → tool-calling design)\n\n";
  md += "**Generated:** 2026-12-27 · **Source:** static analysis of `src/app/api/**/route.ts` (`scripts/generate-agent-tool-catalog.mjs`)\n";
  md += "**Evidence:** Discovered (source) — no server/DB. Regenerate: `node scripts/generate-agent-tool-catalog.mjs --json /tmp/agent-tools.json --md docs/agent-tool-catalog.md`\n\n";
  md += "## Summary\n\n| Metric | Value |\n|---|---|\n";
  md += `| API route files scanned | ${summary.route_files} |\n`;
  md += `| Candidate agent tools | ${summary.candidate_tools} |\n`;
  md += `| Excluded plumbing (auth/webhooks/sse/etc.) | ${summary.excluded_plumbing} |\n`;
  md += `| Domains | ${summary.domains} |\n`;
  md += `| By risk | ${Object.entries(summary.by_risk).map(([k, v]) => `${k}: ${v}`).join(", ")} |\n`;
  md += `| By capability | ${Object.entries(summary.by_capability).map(([k, v]) => `${k}: ${v}`).join(", ")} |\n\n`;
  md += "## How this maps to the existing tool-calling stack\n\n";
  md += "- **Executor:** `src/lib/agent/toolGateway.ts` (`executeAgentTool`) — the single agent backend.\n";
  md += "- **Role gate:** `model-runtime/permission-engine.ts` (`canInvokeAgentTool`) — maps `AgentToolIdentity` → `requiredCapabilities` (`agent.read` / `agent.propose` / `agent.write`).\n";
  md += "- **Read tools:** `src/lib/agent/tools/<role>/read-tools.ts` (48 role dirs) — pure reads returning `ReadOutcome<T>`.\n";
  md += "- **External registry:** `src/lib/mcp/external-read-only-registry.ts` — deny-by-default, read-only only.\n";
  md += "- **This catalog** is the *design input*: each row is a candidate tool. A tool becomes invokable only when (a) it appears in `AgentToolIdentity`, (b) `permission-engine` grants the capability to the caller's role, and (c) a handler exists in `toolGateway` or a role read-tools module. The catalog does NOT auto-register anything.\n\n";
  md += "## Tool name convention\n\n";
  md += "`<domain>.<verb>_<resource>` — e.g. `admin.attendance.get_roster`, `faculty.get_my_classes`. `parameterized: true` means the route has a dynamic segment (`[id]`) that must become a tool argument.\n\n";
  md += "## Risk & capability classes\n\n";
  md += "| Class | Meaning | Capability |\n|---|---|---|\n";
  md += "| `read` | GET, non-sensitive | `agent.read` |\n";
  md += "| `sensitive_read` | GET over security/audit/credentials | `agent.read` + step-up |\n";
  md += "| `write` | POST/PUT/PATCH/DELETE | `agent.propose` (POST) or `agent.write` (PUT/PATCH/DELETE) |\n\n";
  md += "---\n\n## Catalog by domain\n\n";
  for (const [domain, list] of Object.entries(byDomain).sort()) {
    md += `### \`${domain}\` — ${list.length} tool${list.length > 1 ? "s" : ""}\n\n`;
    md += "| Tool | Method | Route | Role gate | Risk | Capability |\n|---|---|---|---|---|---|\n";
    for (const t of list) {
      const roles = t.explicitRoles.length ? t.explicitRoles.join(", ") : t.frameworkDefaultAdmin ? "admin+sysadmin *(default)*" : t.guards.length ? "authenticated" : "**NONE** 🔴";
      md += `| \`${t.toolName}\` | ${t.method} | \`${t.route}\` | ${roles} | ${t.risk} | ${t.capability} |\n`;
    }
    md += "\n";
  }
  md += "---\n\n## Excluded plumbing (not agent tools)\n\n";
  md += "These routes are auth/session/webhook/stream surfaces — excluded from the agent tool surface by design:\n\n";
  for (const e of excluded) md += `- \`${e.method} ${e.route}\` (${e.file})\n`;
  md += "\n";
  writeFileSync(mdOut, md);
}

console.log(JSON.stringify(summary, null, 2));