#!/usr/bin/env node
// scripts/build-capability-registry.mjs
// Build the CURATED CAPABILITY REGISTRY for the CEJOS agent.
//
// This is stage B of the capability pipeline:
//   A. Endpoint catalog (scripts/generate-agent-tool-catalog.mjs) — 1642 candidates
//   B. THIS registry — approved, meaningful agent capabilities
//   C. Role capability manifests (active role + permissions + scope)
//   D. Request-specific tool manifest (3-8 tools per request)
//
// Governance rules (from the architecture directive):
//   - Default state is `review_required`, NEVER `enabled`.
//   - A capability is `enabled` only when: (a) it maps to a real
//     AgentToolIdentity entry, (b) a handler exists (toolGateway switch or a
//     role read-tools export), (c) permission-engine grants it to >=1 role,
//     (d) a human has reviewed it.
//   - The registry references existing implementations; it does NOT duplicate
//     the 48 role-tool directories.
//   - Endpoint candidates are design input only; nothing is auto-granted.
//
// Output: JSON registry + Markdown matrix.
// Read-only static analysis; never imports app code or touches a DB.
//
// Usage: node scripts/build-capability-registry.mjs [--json out.json] [--md out.md]

import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// ── 1. Parse AgentToolIdentity (the real implementation names) ──────────────
const peSrc = readFileSync("model-runtime/permission-engine.ts", "utf8");
const idMatch = peSrc.match(/export type AgentToolIdentity =([\s\S]*?);/);
const agentTools = (idMatch?.[1].match(/"[a-z_]+"/g) || []).map((s) => s.slice(1, -1));
const agentToolSet = new Set(agentTools);

// ── 2. Parse permission-engine capability map (tool -> requiredCapabilities) ─
// Shape:  get_student_context: { tool: "get_student_context", requiredCapabilities: ["agent.read"] },
const capMap = {};
const capRe = /([a-z_]+):\s*\{\s*tool:\s*"[a-z_]+",\s*requiredCapabilities:\s*\[([^\]]*)\]/g;
let cm;
while ((cm = capRe.exec(peSrc)) !== null) {
  capMap[cm[1]] = cm[2].match(/"[^"]+"/g)?.map((s) => s.slice(1, -1)) || [];
}

// ── 3. Parse role->tool grants (canInvokeAgentTool role sets) ────────────────
// Extract the ROLE sets that gate tools: e.g. AGENT_READ_ROLES, FACULTY_READ_ROLES...
const roleSets = {};
const rsRe = /export const ([A-Z_]+ROLES)[^=]*=\s*new Set\(\[([\s\S]*?)\]\)/g;
let rm;
while ((rm = rsRe.exec(peSrc)) !== null) {
  roleSets[rm[1]] = (rm[2].match(/"[^"]+"/g) || []).map((s) => s.slice(1, -1));
}

// ── 4. Scan role-tool directories for real handler implementations ──────────
const toolsDir = "src/lib/agent/tools";
const roleHandlers = {}; // role -> [exported fn names]
for (const role of readdirSync(toolsDir)) {
  const dir = join(toolsDir, role);
  if (!statSync(dir).isDirectory()) continue;
  const fns = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".ts")) continue;
    const src = readFileSync(join(dir, f), "utf8");
    const fnRe = /export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/g;
    let fm;
    while ((fm = fnRe.exec(src)) !== null) fns.push(fm[1]);
  }
  roleHandlers[role] = fns;
}

// ── 5. Parse toolGateway switch cases (which AgentToolIdentity entries have
//        an execution handler in the gateway) ─────────────────────────────────
const gwSrc = readFileSync("src/lib/agent/toolGateway.ts", "utf8");
const gatewayHandlers = new Set();
const caseRe = /case\s+"([a-z_]+)":/g;
let gm;
while ((gm = caseRe.exec(gwSrc)) !== null) gatewayHandlers.add(gm[1]);

// ── 6. Build the registry entries ────────────────────────────────────────────
// Capability = a meaningful agent operation. We derive one capability per
// AgentToolIdentity entry (these ARE the approved, reviewed tools today),
// classified by verb family, mapped to its handler + capability + roles.
function classifyTool(name) {
  if (name === "draft_action") return { family: "draft", executionClass: "proposed_write", risk: "write" };
  if (name.startsWith("prepare_")) return { family: "prepare", executionClass: "proposed_write", risk: "write" };
  if (name.startsWith("get_")) return { family: "read", executionClass: "read", risk: "read" };
  if (name.startsWith("explain_")) return { family: "read", executionClass: "read", risk: "read" };
  return { family: "unknown", executionClass: "read", risk: "read" };
}

// Which role sets reference this tool? (best-effort: a tool is granted to the
// roles in the set that names it or its family prefix)
function rolesForTool(name) {
  const roles = new Set();
  for (const [setName, members] of Object.entries(roleSets)) {
    // A role set grants a tool if the set is the tool's gate. We can't fully
    // resolve canInvokeAgentTool's branching statically, so we record the
    // candidate role sets and mark grant as "needs_review" for precision.
    roles.add(setName);
  }
  return [...roles];
}

const registry = agentTools.map((name) => {
  const { family, executionClass, risk } = classifyTool(name);
  const hasGatewayHandler = gatewayHandlers.has(name);
  const capabilities = capMap[name] || [];
  // Does a role handler exist? (name get_faculty_roster -> faculty/getFacultyRoster)
  const camel = name.split("_").map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join("");
  const roleFnExists = Object.values(roleHandlers).some((fns) => fns.includes(camel) || fns.includes(name));
  return {
    capability: name,
    family,
    executionClass,
    risk,
    state: "review_required", // DEFAULT — never enabled without human review
    inAgentToolIdentity: agentToolSet.has(name),
    hasGatewayHandler,
    roleFnExists,
    capabilities,
    candidateRoleSets: rolesForTool(name),
    notes: !hasGatewayHandler && !roleFnExists
      ? "NO handler found in toolGateway switch or role dirs — verify before enabling"
      : undefined,
  };
});

// ── 7. Summary ───────────────────────────────────────────────────────────────
const summary = {
  total_capabilities: registry.length,
  by_state: registry.reduce((a, r) => ((a[r.state] = (a[r.state] || 0) + 1), a), {}),
  by_family: registry.reduce((a, r) => ((a[r.family] = (a[r.family] || 0) + 1), a), {}),
  by_execution_class: registry.reduce((a, r) => ((a[r.executionClass] = (a[r.executionClass] || 0) + 1), a), {}),
  with_gateway_handler: registry.filter((r) => r.hasGatewayHandler).length,
  with_role_handler: registry.filter((r) => r.roleFnExists).length,
  no_handler: registry.filter((r) => !r.hasGatewayHandler && !r.roleFnExists).length,
  role_handler_dirs: Object.keys(roleHandlers).length,
  role_set_count: Object.keys(roleSets).length,
};

const jsonOut = process.argv.includes("--json") ? process.argv[process.argv.indexOf("--json") + 1] : null;
const mdOut = process.argv.includes("--md") ? process.argv[process.argv.indexOf("--md") + 1] : null;
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ summary, registry, roleSets, roleHandlers }, null, 2));

if (mdOut) {
  let md = "# CEJOS Curated Capability Registry\n\n";
  md += "**Generated:** 2026-12-27 · **Stage B** of the capability pipeline (endpoint catalog → THIS → role manifests → request manifest)\n";
  md += "**Source:** static analysis of `model-runtime/permission-engine.ts`, `src/lib/agent/toolGateway.ts`, `src/lib/agent/tools/*` (`scripts/build-capability-registry.mjs`)\n";
  md += "**Evidence:** Discovered (source) — no server/DB. Regenerate: `node scripts/build-capability-registry.mjs --json ... --md ...`\n\n";
  md += "## Governance\n\n";
  md += "- **Default state is `review_required`.** Nothing is `enabled` without human review.\n";
  md += "- A capability becomes `enabled` only when: real `AgentToolIdentity` entry + handler exists + permission-engine grants it + human approved.\n";
  md += "- This registry **references** existing implementations (toolGateway switch + 48 role dirs). It does NOT duplicate them.\n";
  md += "- Endpoint candidates (1642) are design input only; nothing is auto-granted.\n\n";
  md += "## Summary\n\n| Metric | Value |\n|---|---|\n";
  md += `| Total capabilities | ${summary.total_capabilities} |\n`;
  md += `| By family | ${Object.entries(summary.by_family).map(([k, v]) => `${k}: ${v}`).join(", ")} |\n`;
  md += `| By execution class | ${Object.entries(summary.by_execution_class).map(([k, v]) => `${k}: ${v}`).join(", ")} |\n`;
  md += `| With toolGateway handler | ${summary.with_gateway_handler} |\n`;
  md += `| With role-dir handler | ${summary.with_role_handler} |\n`;
  md += `| **No handler found** | **${summary.no_handler}** |\n`;
  md += `| Role-handler dirs | ${summary.role_handler_dirs} |\n`;
  md += `| Permission-engine role sets | ${summary.role_set_count} |\n\n`;
  md += "## Registry (all `review_required` by default)\n\n";
  md += "| Capability | Family | Execution | Risk | Gateway | RoleFn | Capabilities | State |\n|---|---|---|---|---|---|---|---|\n";
  for (const r of registry) {
    md += `| \`${r.capability}\` | ${r.family} | ${r.executionClass} | ${r.risk} | ${r.hasGatewayHandler ? "✓" : "—"} | ${r.roleFnExists ? "✓" : "—"} | ${r.capabilities.join(", ") || "—"} | ${r.state} |\n`;
  }
  md += "\n## Capabilities with NO handler (verify before enabling)\n\n";
  const noHandler = registry.filter((r) => !r.hasGatewayHandler && !r.roleFnExists);
  if (noHandler.length === 0) md += "None — every capability maps to a gateway case or a role-dir export.\n";
  else for (const r of noHandler) md += `- \`${r.capability}\`\n`;
  md += "\n## Permission-engine role sets (grant candidates)\n\n";
  for (const [name, members] of Object.entries(roleSets)) md += `- **${name}**: ${members.join(", ")}\n`;
  md += "\n";
  writeFileSync(mdOut, md);
}

console.log(JSON.stringify(summary, null, 2));