#!/usr/bin/env node
/* Static gap scanner for the admin surface.
 * 1) DEAD_LINK : href/router.push targets with no matching page.tsx
 * 2) BROKEN_API: fetch() targets with no route.ts file (any method)
 * Verification-only: prints findings, exits 0.
 */
const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
function sh(cmd) { return execSync(cmd, { cwd: ROOT, maxBuffer: 1024 * 1024 * 64 }).toString(); }

// ---- build the real page universe (group-agnostic) ----
const pageFiles = sh('find src/app -name "page.tsx" | sort').split("\n").filter(Boolean);
const realPages = new Set();
for (const f of pageFiles) {
  let p = f.replace(/^src\/app\//, "").replace(/\/page\.tsx$/, "");
  // strip route groups like (admin), (student)
  p = p.replace(/\([^)]+\)\//g, "");
  realPages.add("/" + p);
}

// A URL target matches if some real page equals it, or equals it with
// dynamic segments (…/[id]/…) generalized to placeholders.
function pageMatches(target) {
  const clean = target.split("?")[0].split("#")[0];
  if (realPages.has(clean)) return true;
  // generalize: replace each concrete last segment with [param] candidates
  const segs = clean.split("/").filter(Boolean);
  for (let i = segs.length; i >= 1; i--) {
    const cand = "/" + segs.slice(0, i).concat(segs.slice(i).map(() => "[*]")).join("/");
    // match against pages where [*] == one concrete segment
    for (const p of realPages) {
      const psegs = p.split("/").filter(Boolean);
      if (psegs.length !== segs.length) continue;
      let ok = true;
      for (let s = 0; s < segs.length; s++) {
        const want = segs[s];
        const have = psegs[s];
        if (want === "[*]") { if (!/^[^/\[\]]+$/.test(have)) { ok = false; break; } }
        else if (want === have) continue;
        else if (have.startsWith("[") && have.endsWith("]")) continue; // page [id]
        else { ok = false; break; }
      }
      if (ok) return true;
    }
  }
  return false;
}

// ---- scan admin UI files ----
const uiFiles = sh('find "src/app/(admin)" "src/components/admin" "src/components/security" "src/components/governance" "src/components/circulars" "src/components/mess" "src/components/shared" -name "*.tsx" 2>/dev/null | sort').split("\n").filter(Boolean);

const targets = new Set();
for (const f of uiFiles) {
  const src = fs.readFileSync(f, "utf8");
  let m;
  const pushRe = /router\.push\(\s*["'`]([^"'`]+)["'`]\s*\)/g;
  const hrefRe = /href=["'`]([^"'`]+)["'`]/g;
  while ((m = pushRe.exec(src))) targets.add(m[1]);
  while ((m = hrefRe.exec(src))) targets.add(m[1]);
}

const dead = [];
for (const t of targets) {
  if (!/^\/(admin|sysadmin|principal|vice-principal|supervisor|operator|gate|worker|warden)\//.test(t)) continue;
  if (!pageMatches(t)) dead.push(t);
}

// ---- API targets ----
const apiTargets = new Map();
for (const f of uiFiles) {
  const src = fs.readFileSync(f, "utf8");
  let m;
  const re = /fetch\(\s*(?:[`"']([^`"']+)[`"']|`([^`$]+)\$\{[^}]*\}([^`]*)`)/g;
  while ((m = re.exec(src))) {
    let url = m[1] ?? m[2] + "{param}" + (m[3] ?? "");
    if (!url.startsWith("/api/")) continue;
    if (url.includes("{param}")) url = url.replace(/\{param\}/, "*");
    apiTargets.set(url + " @ " + f, url);
  }
}
// template-literal fetches with ${} — capture the literal prefix only
for (const f of uiFiles) {
  const src = fs.readFileSync(f, "utf8");
  let m;
  const re = /fetch\(\s*`([^`$]+)\$\{/g;
  while ((m = re.exec(src))) {
    const prefix = m[1];
    if (!prefix.startsWith("/api/")) continue;
    apiTargets.set(prefix + "*" + " @ " + f, prefix + "*");
  }
}

const apiFiles = sh('find src/app/api -name "route.ts" | sort').split("\n").filter(Boolean);
function apiExists(urlPattern) {
  const u = urlPattern.split("?")[0];
  let segs = u.split("/").filter(Boolean); // api, x, y
  segs = segs.slice(1);
  if (segs.length === 0) return false;
  // replace "*" with any single segment; match against route dirs
  const routeDirs = apiFiles.map((f) => f.replace(/^src\/app\/api\//, "").replace(/\/route\.tsx?$/, ""));
  for (const dir of routeDirs) {
    const dsegs = dir.split("/");
    if (dsegs.length > segs.length) continue;
    let ok = true;
    for (let i = 0; i < dsegs.length; i++) {
      const want = segs[i];
      const have = dsegs[i];
      if (want === have) continue;
      if (want === "*" || (have.startsWith("[") && have.endsWith("]"))) continue;
      ok = false;
      break;
    }
    if (ok) return true;
  }
  return false;
}

const brokenApis = [...new Set(apiTargets.values())].filter((u) => !apiExists(u));

console.log("=== DEAD NAV LINKS (no matching page) ===");
[...new Set(dead)].sort().forEach((d) => console.log("  " + d));
console.log("\n=== BROKEN API CALLS (no matching route file) ===");
brokenApis.sort().forEach((d) => console.log("  " + d));
console.log(`\nTotals: ${new Set(dead).size} dead links, ${brokenApis.length} broken API URLs`);
