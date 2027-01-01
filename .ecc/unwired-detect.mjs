#!/usr/bin/env node
import fs from "fs";
import path from "path";

const ROOT = "/Users/akarsh/monitoring";
const SRC = path.join(ROOT, "src");
let vercelCrons = [];
try {
  const vj = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  vercelCrons = (vj.crons || []).map(c => c.path);
} catch {}
const IA = JSON.parse(fs.readFileSync(path.join(ROOT, "packages/sysadmin-console-kit/manifest/ia.json"), "utf8"));
const ADMIN_IA_PATH = path.join(ROOT, "packages/admin-console-kit/manifest/ia.json");
const ADMIN_IA = fs.existsSync(ADMIN_IA_PATH) ? JSON.parse(fs.readFileSync(ADMIN_IA_PATH, "utf8")) : null;

const ROUTE_GROUPS = ["(admin)", "(sysadmin)", "(student)", "(approver)", "(supervisor)", "(ops)", "(person)", "(family)", "(home)", "(mess)", "(operator)"];

// ── 1. Build known-reachable sets from navigation systems ─────────────
const reachableRoutes = new Set(); // full route paths

// From manifests: /sysadmin/{route} and /admin/{route} for each page
function walkManifestPage(p, prefix) {
  if (p.href) reachableRoutes.add(p.href);
  else if (p.route) reachableRoutes.add(prefix + p.route);
  for (const c of p.children || []) walkManifestPage(c, prefix);
}
function walkManifest(cats, personal, prefix) {
  for (const cat of cats || []) {
    for (const p of cat.pages || []) walkManifestPage(p, prefix);
  }
  for (const p of personal || []) walkManifestPage(p, prefix);
}
walkManifest(IA.categories, IA.personal, "/sysadmin/");
if (ADMIN_IA) walkManifest(ADMIN_IA.categories, ADMIN_IA.personal, "/admin/");

// From NavigationRail.tsx: BASE="/sysadmin/cejos" + items[].href
const navRailContent = fs.readFileSync(path.join(SRC, "components/cejos/shell/NavigationRail.tsx"), "utf8");
// Extract the navSections array — find hrefs inside it
const cejosBase = "/sysadmin/cejos";
// Match href: "..." within the navSections section (lines 28-67)
const navSectionMatch = navRailContent.match(/const navSections = \[([\s\S]*?)\];/);
if (navSectionMatch) {
  const sectionBlock = navSectionMatch[1];
  const hrefs = [...sectionBlock.matchAll(/href: "([^"]+)"/g)].map(m => m[1]);
  for (const h of hrefs) {
    if (h.startsWith("/")) reachableRoutes.add(cejosBase + h);
  }
}

// From Sidebar.tsx (shared) — check for href patterns
const sharedSidebar = fs.readFileSync(path.join(SRC, "components/shared/Sidebar.tsx"), "utf8");
const sharedHrefs = [...sharedSidebar.matchAll(/href:\s*["'`]([^"'`]+)["'`]/g)].map(m => m[1]);
for (const h of sharedHrefs) {
  if (h.startsWith("/") && !h.includes("${")) reachableRoutes.add(h);
}

// ── 2. Collect all page.tsx files ─────────────────────────────────────
const pageFiles = [];
function walk(dir, into) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, into);
    else if (entry.name === "page.tsx") into.push(full);
  }
}
walk(SRC, pageFiles);

function pageFileToRoute(file) {
  let rel = file.slice(SRC.length + 1, -"page.tsx".length);
  if (rel.startsWith("app/")) rel = rel.slice(4);
  const parts = rel.split("/").filter(p => p && !ROUTE_GROUPS.includes(p));
  return "/" + parts.join("/");
}

// ── 3. Build search corpus (all source files) ──────────────────────────
const allSrcFiles = [];
function walkAll(dir, into) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith(".") && entry.name !== "node_modules") walkAll(full, into);
    } else if (entry.name.match(/\.(ts|tsx|js|jsx)$/)) into.push(full);
  }
}
walkAll(SRC, allSrcFiles);

const corpus = new Map();
for (const f of allSrcFiles) {
  try { corpus.set(f, fs.readFileSync(f, "utf8")); } catch {}
}

const BT = String.raw`\``;

function routeRegex(route) {
  const escaped = route.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`["'${BT}]${escaped}["'${BT}]`);
}

// For a page route, check: (a) in known reachable set, (b) appears as full path in source
// (c) route segment appears in ia.json (for sysadmin), (d) in NavigationRail
function isWired(route, file) {
  if (route === "/") return true;
  // 1. Known reachable (manifest + nav rail)
  if (reachableRoutes.has(route)) return true;
  // 2. Exact path match in any source file
  const re = routeRegex(route);
  for (const content of corpus.values()) {
    if (re.test(content)) return true;
  }
  // 3. For sysadmin pages: check if route segment exists in ia.json
  if (route.startsWith("/sysadmin/")) {
    const seg = route.replace("/sysadmin/", "");
    const segRe = new RegExp(`"route":\\s*"${seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`);
    for (const content of corpus.values()) {
      if (segRe.test(content)) return true;
    }
    // Also check NavigationRail with /cejos/ prefix
    const cejosSeg = "/cejos/" + seg;
    const cejosRe = new RegExp(`href:\\s*"${cejosSeg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`);
    if (cejosRe.test(navRailContent)) return true;
  }
  return false;
}

console.log("=== UNWIRED PAGES (after manifest/navigation-aware detection) ===");
const unwiredPages = [];
for (const f of pageFiles) {
  const route = pageFileToRoute(f);
  if (route === "/") continue;
  if (route.includes("[")) continue; // dynamic
  if (!isWired(route, f)) {
    unwiredPages.push(route);
  }
}
for (const r of unwiredPages) console.log(r);
console.log(`Total: ${unwiredPages.length}\n`);

// ── 4. API endpoints ───────────────────────────────────────────────────
const apiFiles = [];
function walkApi(dir, into) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkApi(full, into);
    else if (entry.name === "route.ts" && dir.includes("/api/")) into.push(full);
  }
}
walkApi(SRC, apiFiles);

function apiFileToRoute(file) {
  let rel = file.slice(SRC.length + 1, -"route.ts".length);
  if (rel.startsWith("app/")) rel = rel.slice(4);
  return "/" + rel.replace(/\/$/, "");
}

function apiIsWired(route) {
  if (route.includes("[")) return true; // dynamic
  if (route.startsWith("/api/webhooks")) return true; // external
  if (route.startsWith("/api/auth/")) return true; // called by auth flows
  if (route.startsWith("/api/telegram")) return true;
  if (route.startsWith("/api/ws")) return true;
  // Cron routes scheduled in vercel.json are wired (scheduler, not client fetch)
  if (route.startsWith("/api/cron") && vercelCrons.includes(route)) return true;
  // Exact path in source (fetch calls, imports, etc.)
  const re = routeRegex(route);
  for (const content of corpus.values()) {
    if (re.test(content)) return true;
  }
  // Also check for the path without /api/ prefix (some might use shorter forms)
  const noApi = route.replace(/^\/api\//, "");
  const noApiRe = routeRegex(noApi);
  for (const content of corpus.values()) {
    if (noApiRe.test(content)) return true;
  }
  return false;
}

console.log("=== UNWIRED API ENDPOINTS ===");
const unwiredApis = [];
for (const f of apiFiles) {
  const route = apiFileToRoute(f);
  if (!apiIsWired(route)) {
    unwiredApis.push(route);
  }
}
for (const r of unwiredApis) console.log(r);
console.log(`Total: ${unwiredApis.length}\n`);
