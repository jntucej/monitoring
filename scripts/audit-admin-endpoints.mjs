#!/usr/bin/env node
// scripts/audit-admin-endpoints.mjs
// COMPLETE admin endpoint inventory + authz map.
//
// For every src/app/api/admin/**/route.ts:
//   - exported HTTP methods
//   - guard(s) applied per method (withAuthorization / withApiChain /
//     withAdminMutation / withMessMutation / withMutationGuard / requireRole /
//     bare export = UNGUARDED)
//   - effective required role (explicit options.requiredRole, else the
//     framework default for /api/admin/* = admin+sysadmin via withAuthorization)
//   - flags every method that reaches the handler WITHOUT a role check
//
// Read-only static analysis; never imports app code or touches a DB.
// Usage: node scripts/audit-admin-endpoints.mjs [--json out.json]

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const API_ROOT = "src/app/api/admin";
const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (entry === "route.ts" || entry === "route.tsx") out.push(p);
  }
  return out;
}

// Strip comments so guard names inside comments (e.g. "requireRole would go
// here") don't produce false positives. Keeps string literals intact enough
// for role-array parsing (roles are inside strings, which we keep).
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "") // block comments
    .replace(/(^|[^:"'\\])\/\/[^\n]*/g, "$1"); // line comments (naive; good enough here)
}

// Capture the full export statement (balanced parens for const-style).
function extractExports(src) {
  const results = [];
  for (const m of HTTP_METHODS) {
    const re = new RegExp(`export\\s+(?:async\\s+)?(?:const|let|var|function)\\s+${m}\\b`, "g");
    let match;
    while ((match = re.exec(src)) !== null) {
      const start = match.index;
      const afterEq = src.indexOf("=", start);
      const isConst =
        afterEq !== -1 &&
        afterEq - start < match[0].length + 2 &&
        /=/.test(src.slice(start, afterEq + 1));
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
        // function-style: capture to the next top-level export or EOF
        const next = src.indexOf("\nexport", start + match[0].length);
        end = next === -1 ? src.length : next;
      }
      results.push({ method: m, text: src.slice(start, end) });
    }
  }
  return results;
}

// Detect guards + role options from a single export statement.
function analyze(text, filePath) {
  const guards = [];
  const guardRe =
    /withAuthorization|withApiChain|withAdminMutation|withMessMutation|withMutationGuard|requireRole|requirePermission|getAuthenticatedUser|requireAuth/g;
  let g;
  while ((g = guardRe.exec(text)) !== null) guards.push(g[0]);
  const uniqueGuards = [...new Set(guards)];

  // Explicit requiredRole options (array or single string).
  const roleMatches = [...text.matchAll(/requiredRole\s*:\s*(\[[^\]]*\]|"[^"]+"|'[^']+'|[A-Za-z_.]+)/g)];
  const roles = new Set();
  for (const rm of roleMatches) {
    const raw = rm[1];
    if (raw.startsWith("[")) {
      raw.slice(1, -1).split(",").forEach((r) => {
        const t = r.trim().replace(/['"]/g, "");
        if (t) roles.add(t);
      });
    } else if (raw.startsWith('"') || raw.startsWith("'")) {
      roles.add(raw.slice(1, -1));
    } else if (raw.includes("TIER.")) {
      roles.add(raw); // TIER.ADMIN etc — resolved separately
    } else {
      roles.add(raw);
    }
  }

  // Resolve TIER references.
  const tierMap = {
    "TIER.ADMIN": ["admin", "sysadmin"],
    "TIER.SYSADMIN": ["sysadmin"],
    "TIER.OPERATOR": ["operator", "principal", "admin", "sysadmin"],
    "TIER.MESS_INCHARGE": ["mess_incharge", "principal", "admin", "sysadmin"],
  };
  for (const r of [...roles]) {
    if (tierMap[r]) { tierMap[r].forEach((x) => roles.add(x)); roles.delete(r); }
  }

  const hasRoleCheck = uniqueGuards.some((x) =>
    ["withAuthorization", "withApiChain", "withAdminMutation", "withMessMutation", "withMutationGuard", "requireRole", "requirePermission"].includes(x)
  );

  // Framework default: withAuthorization auto-gates /api/admin/* to admin+sysadmin
  // when no explicit requiredRole. So a guarded route with no explicit role still
  // gets admin+sysadmin.
  const frameworkDefault =
    uniqueGuards.includes("withAuthorization") && roles.size === 0;

  return {
    guards: uniqueGuards,
    explicitRoles: [...roles],
    frameworkDefaultAdmin: frameworkDefault,
    hasRoleCheck,
  };
}

const files = walk(API_ROOT);
const rows = [];
let unguardedCount = 0;

for (const file of files) {
  const src = stripComments(readFileSync(file, "utf-8"));
  const exports = extractExports(src);
  const rel = relative(".", file);
  for (const { method, text } of exports) {
    const a = analyze(text, file);
    const effective =
      a.explicitRoles.length > 0
        ? a.explicitRoles
        : a.frameworkDefaultAdmin
        ? ["admin", "sysadmin (framework default)"]
        : [];
    if (!a.hasRoleCheck) unguardedCount++;
    rows.push({
      route: "/api/admin/" + rel.replace("src/app/api/admin/", "").replace(/\/route\.tsx?$/, ""),
      method,
      file: rel,
      guards: a.guards,
      explicitRoles: a.explicitRoles,
      effectiveRoles: effective,
      roleChecked: a.hasRoleCheck,
    });
  }
}

rows.sort((x, y) => x.route.localeCompare(y.route) || x.method.localeCompare(y.method));

const unguarded = rows.filter((r) => !r.roleChecked);
const summary = {
  admin_route_files: files.length,
  total_method_endpoints: rows.length,
  role_checked: rows.length - unguarded.length,
  unguarded: unguarded.length,
};

const out = { summary, rows, unguarded };
const jsonOut = process.argv.includes("--json")
  ? process.argv[process.argv.indexOf("--json") + 1]
  : null;
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(out, null, 2));

console.log(JSON.stringify(summary, null, 2));
if (unguarded.length) {
  console.log("\n=== UNGUARDED admin endpoints (no role check) ===");
  for (const u of unguarded) console.log(`  ${u.method} ${u.route}  [${u.file}]`);
}