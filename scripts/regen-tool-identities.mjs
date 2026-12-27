// Regenerates src/lib/agent/tool-identities.ts from the AgentToolIdentity union.
// Run: node scripts/regen-tool-identities.mjs
import { readFileSync, writeFileSync } from "node:fs";

const src = readFileSync("model-runtime/permission-engine.ts", "utf8");
const m = src.match(/export type AgentToolIdentity =([\s\S]*?);/);
if (!m) throw new Error("AgentToolIdentity union not found");
const tools = (m[1].match(/"[a-z_]+"/g) || []).map((s) => s.slice(1, -1));
if (tools.length === 0) throw new Error("no tools parsed");

const header =
  "// src/lib/agent/tool-identities.ts\n" +
  "// The complete AgentToolIdentity catalog — every tool the permission engine\n" +
  "// knows. Extracted from model-runtime/permission-engine.ts so the capability\n" +
  "// manifest (stage C) can project a role manifest over the FULL identity set\n" +
  "// without re-declaring it. Regenerate with: node scripts/regen-tool-identities.mjs\n" +
  'import type { AgentToolIdentity } from "../../../model-runtime/permission-engine";\n\n' +
  "export const AGENT_TOOL_IDENTITIES: readonly AgentToolIdentity[] = [\n" +
  tools.map((t) => `  "${t}",`).join("\n") +
  "\n];\n";

writeFileSync("src/lib/agent/tool-identities.ts", header);
console.log("written", tools.length, "tool identities");