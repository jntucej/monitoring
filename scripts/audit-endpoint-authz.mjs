#!/usr/bin/env node
// scripts/audit-endpoint-authz.mjs
// Static endpoint-authz inventory scanner.
//
// For every src/app/api/**/route.ts, classify which authorization guards the
// exported HTTP methods use. Read-only; never imports app code or touches a DB.
//
// Guard taxonomy:
//   chain        — withApiChain(...)          (framework auth chain)
//   withAuthz    — withAuthorization(...)
//   getAuthUser  — getAuthenticatedUser / requireAuthUser / requireAuth
//   authCtx      — direct AuthContext plumbing (e.g. agent toolGateway)
//   ratelimit    — withRateLimit only (no auth?)
//   none         — no recognizable guard (candidate P0/P1)
//
// Usage: node scripts/audit-endpoint-authz.mjs [--json out.json]

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const API_ROOT = "src/app/api";
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (entry === "route.ts" || entry === "route.tsx") out.push(p);
  }
  return out;
}

// Extract exported method definitions. Two shapes exist in this codebase:
//   export const GET = withWrapper(handler, opts);      ← wrapper at definition site
//   export async function GET(req) { ... }              ← guards inside the body
// For const-style we capture the whole statement (balanced parens) so wrapper
// names AND their options object are visible; for function-style we capture the
// body for inner-guard scanning.
function extractExports(src) {
  const results = [];
  for (const m of HTTP_METHODS) {
    const re = new RegExp(`export\\s+(?:async\\s+)?(?:const|let|var|function)\\s+${m}\\b`, "g");
    let match;
    while ((match = re.exec(src)) !== null) {
      const start = match.index;
      const isConst = /=/.test(src.slice(match.index, match.index + match[0].length + 3));
      if (isConst) {
        // Balanced-paren scan from the first '(' after '='. Window is generous
        // because some routes compose guards inline:
        //   export const POST = (req) => prodGuard(req) ?? withAuthorization(...)(req)
        const eq = src.indexOf("=", start);
        const parenStart = src.indexOf("(", eq);
        let end = -1;
        if (parenStart !== -1) {
          let depth = 0;
          for (let i = parenStart; i < src.length; i++) {
            if (src[i] === "(") depth++;
            else if (src[i] === ")") { depth--; if (depth === 0) { end = i + 1; break; } }
          }
        }
        const stmt = end !== -1 ? src.slice(start, end) : src.slice(start, start + 2500);
        // Const-style exports wrap a named handler defined elsewhere in the
        // file (e.g. `export const GET = withRateLimit(implGet, ...)` where the
        // guard lives INSIDE implGet's body). Resolve the first identifier
        // argument and scan that handler's body too, so inline guards count.
        let handlerBody = "";
        const argMatch = stmt.match(/\(\s*([A-Za-z_$][\w$]*)\s*[,)]/);
        if (argMatch) {
          const handlerName = argMatch[1];
          const fnRe = new RegExp(
            `(?:async\\s+)?function\\s+${handlerName}\\s*\\(|(?:const|let|var)\\s+${handlerName}\\s*=`,
          );
          const fnMatch = fnRe.exec(src);
          if (fnMatch) {
            const bStart = src.indexOf("{", fnMatch.index);
            if (bStart !== -1) {
              let depth = 0, bEnd = -1;
              for (let i = bStart; i < src.length; i++) {
                if (src[i] === "{") depth++;
                else if (src[i] === "}") { depth--; if (depth === 0) { bEnd = i; break; } }
              }
              if (bEnd !== -1) handlerBody = src.slice(bStart, bEnd + 1);
            }
          }
        }
        results.push({ method: m, decl: stmt, body: handlerBody });
      } else {
        // function-style: capture a window + balanced body for inner guards.
        const window = src.slice(start, start + 1500);
        const bodyStart = window.indexOf("{");
        let body = "";
        if (bodyStart !== -1) {
          let depth = 0, end = -1;
          for (let i = bodyStart; i < window.length; i++) {
            if (window[i] === "{") depth++;
            else if (window[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
          }
          body = end !== -1 ? window.slice(bodyStart, end + 1) : window.slice(bodyStart);
        }
        results.push({ method: m, decl: window.slice(0, bodyStart !== -1 ? bodyStart : 400), body });
      }
    }
  }
  return results;
}

const GUARDS = [
  ["withApiChain", /withApiChain\s*[<(]/],
  ["withAuthorization", /withAuthorization\s*\(/],
  ["withAdminMutation", /withAdminMutation\s*\(/],
  ["withMutationGuard", /withMutationGuard\s*\(/],
  ["withMessMutation", /withMessMutation\s*\(/],
  ["withIamAuth", /withIamAuth\s*\(/],
  ["withIamMutation", /withIamMutation\s*\(/],
  ["requireCronAuth", /requireCronAuth\s*\(/],
  ["getAuthenticatedUser", /\bgetAuthenticatedUser\s*\(/],
  ["requireAuthUser", /\brequireAuthUser\s*\(/],
  ["requireAuthenticatedUser", /\brequireAuthenticatedUser\s*\(/],
  ["requireAuth", /\brequireAuth\s*\(/],
  ["requireSession", /\brequireSession\s*\(/],
  ["assertSession", /\bassertSession\s*\(/],
  ["getSessionUser", /\bgetSessionUser\s*\(/],
  ["authContext", /\brequireAuthContext\s*\(/],
  ["agentGateway", /invokeAgentTool|runAgentTurn|agentToolDispatch/],
  ["withRateLimit", /withRateLimit\s*\(/],
  ["csrf", /assertCsrf|verifyCsrf|checkCsrf/],
];

// Guards that establish authentication/authorization on their own.
const AUTH_GUARDS = new Set([
  "withApiChain", "withAuthorization", "withAdminMutation", "withMutationGuard",
  "withMessMutation", "withIamAuth", "withIamMutation", "requireCronAuth",
  "getAuthenticatedUser", "requireAuthUser", "requireAuthenticatedUser", "requireAuth",
  "requireSession", "assertSession", "getSessionUser", "authContext", "agentGateway",
]);

function classify(decl, body) {
  const hay = decl + "\n" + body;
  const found = [];
  for (const [name, re] of GUARDS) if (re.test(hay)) found.push(name);
  const authFound = found.filter((g) => AUTH_GUARDS.has(g));
  // withApiChain({ auth: "none" }) is an explicit public route — not a defect,
  // but tracked separately so public surface can be reviewed deliberately.
  const explicitPublic = /withApiChain[\s\S]{0,400}auth:\s*["']none["']/.test(hay);
  let tier;
  if (authFound.length > 0) tier = explicitPublic ? "public_explicit" : "guarded";
  else if (found.includes("withRateLimit")) tier = "ratelimit_only";
  else tier = "unguarded";
  return { tier, guards: found, explicitPublic };
}

const files = walk(API_ROOT).sort();
const rows = [];
for (const file of files) {
  const src = readFileSync(file, "utf8");
  const exports = extractExports(src);
  const route = relative("src/app", file).replace(/\/route\.tsx?$/, "") || "/";
  if (exports.length === 0) {
    rows.push({ route, file, methods: [], tier: "no_http_exports", guards: [] });
    continue;
  }
  const perMethod = exports.map(({ method, decl, body }) => {
    const { tier, guards, explicitPublic } = classify(decl, body);
    return { method, tier, guards, explicitPublic };
  });
  const worst = perMethod.some((m) => m.tier === "unguarded")
    ? "unguarded"
    : perMethod.some((m) => m.tier === "ratelimit_only")
      ? "ratelimit_only"
      : perMethod.some((m) => m.tier === "public_explicit")
        ? "public_explicit"
        : "guarded";
  rows.push({ route, file, tier: worst, methods: perMethod });
}

const summary = {
  total_routes: rows.length,
  guarded: rows.filter((r) => r.tier === "guarded").length,
  public_explicit: rows.filter((r) => r.tier === "public_explicit").length,
  ratelimit_only: rows.filter((r) => r.tier === "ratelimit_only").length,
  unguarded: rows.filter((r) => r.tier === "unguarded").length,
  no_http_exports: rows.filter((r) => r.tier === "no_http_exports").length,
};

console.log("=== Endpoint authz inventory (static) ===");
console.log(JSON.stringify(summary, null, 2));
console.log("\n=== UNGUARDED routes (no recognizable auth guard) ===");
for (const r of rows.filter((r) => r.tier === "unguarded")) {
  console.log(`  ${r.route}  [${r.methods.map((m) => m.method).join(",")}]`);
}
console.log("\n=== RATELIMIT-ONLY routes (rate limit but no auth wrapper detected) ===");
for (const r of rows.filter((r) => r.tier === "ratelimit_only")) {
  console.log(`  ${r.route}  [${r.methods.map((m) => m.method).join(",")}]`);
}

const jsonIdx = process.argv.indexOf("--json");
if (jsonIdx !== -1 && process.argv[jsonIdx + 1]) {
  writeFileSync(process.argv[jsonIdx + 1], JSON.stringify({ summary, rows }, null, 2));
  console.log(`\nJSON written to ${process.argv[jsonIdx + 1]}`);
}