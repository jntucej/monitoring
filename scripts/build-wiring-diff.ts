#!/usr/bin/env node
/**
 * scripts/build-wiring-diff.ts - no-server wiring audit.
 *
 * Cross-references frontend fetch calls against backend API route handlers
 * Backend API route handlers live under src/app/api as route.ts files.
 * Produces a wiring report:
 *   1. frontend calls with no matching backend route
 *   2. backend routes with no discovered frontend caller
 *   3. HTTP method mismatches (verb not exported by the matching route file)
 *   4. dynamic-route parameter mismatches ([param] segment vs concrete value)
 *   5. statically unresolvable calls (template-literal URLs with runtime parts)
 *   6. out-of-scope communication paths (server actions, websockets, emitters)
 *
 * Output: JSON at .wiring-diff.json + a human summary to stdout.
 *
 * Run: npx tsx scripts/build-wiring-diff.ts
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from "fs";
import { join, relative } from "path";

const ROOT = process.cwd();

// - types -
interface BackendRoute {
  path: string;
  file: string;
  verbs: string[];
  isDynamic: boolean;
}
interface FrontendCall {
  method: string;
  url: string;
  file: string;
  line: number;
  dynamic: boolean;
  raw: string;
}
interface OutOfScope {
  serverActionExports: number;
  websocketClients: number;
  emitCalls: number;
}
interface WiringReport {
  generatedAt: string;
  backendRouteCount: number;
  frontendCallCount: number;
  frontendDynamicCallCount: number;
  matched: Array<{ call: string; route: string; verbs: string[] }>;
  unmatchedFrontendCalls: Array<{ call: string; method: string; url: string; file: string; line: number }>;
  unreferencedBackendRoutes: Array<{ path: string; file: string; verbs: string[] }>;
  methodMismatches: Array<{ call: string; method: string; url: string; file: string; line: number; route: string; verbs: string[] }>;
  dynamicParameterMatches: Array<{ call: string; method: string; url: string; route: string }>;
  unresolvable: Array<{ call: string; method: string; url: string; file: string; line: number; raw: string }>;
  outOfScope: OutOfScope;
}

// - backend route discovery ---------------------------------------------------
const HTTP_VERBS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

function discoverBackendRoutes(): BackendRoute[] {
  const apiDir = join(ROOT, "src", "app", "api");
  const files: string[] = [];
  const walk = (dir: string) => {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      const full = join(dir, name);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) walk(full);
      else if (name === "route.ts") files.push(full);
    }
  };
  walk(apiDir);

  const routes: BackendRoute[] = [];
  const verbRe = new RegExp(
    "export\\s+(?:const|async\\s+function|function)\\s+(" + HTTP_VERBS.join("|") + ")\\b",
    "gm"
  );

  for (const file of files) {
    const src = readFileSync(file, "utf8");
    const verbs = new Set<string>();
    let m: RegExpExecArray | null;
    verbRe.lastIndex = 0;
    while ((m = verbRe.exec(src))) {
      verbs.add(m[1]);
    }
    // re-export form: export { GET, POST } from "./handler"
    const reExport = src.match(/\bexport\s*\{([^}]+)\}\s*(?:from\s*)?/g) ?? [];
    for (const block of reExport) {
      const inner = block.replace(/\bexport\s*\{|\}/g, "").replace(/\bfrom\b.*/, "");
      for (const part of inner.split(",")) {
        const name = part.trim().split(/\s+/).pop() ?? "";
        if (HTTP_VERBS.includes(name)) verbs.add(name);
      }
    }
    // route path relative to src/app/api, e.g. /attendance/records/[id]
    const marker = "src" + String.fromCharCode(47) + "app" + String.fromCharCode(47) + "api" + String.fromCharCode(47);
    const idx = file.indexOf(marker);
    const rel = idx >= 0 ? file.slice(idx + marker.length, -("route.ts".length)) : "";
    const path = "/" + rel.replace(/\/+$/, "");
    routes.push({
      path: path === "/" ? "" : path,
      file,
      verbs: [...verbs].sort(),
      isDynamic: path.includes("["),
    });
  }
  return routes;
}

// - frontend call discovery ---------------------------------------------------
function discoverFrontendCalls(): { calls: FrontendCall[]; outOfScope: OutOfScope } {
  const calls: FrontendCall[] = [];
  const seen = new Set<string>();
  const outOfScope: OutOfScope = { serverActionExports: 0, websocketClients: 0, emitCalls: 0 };

  function record(method: string, url: string, file: string, dynamic: boolean, srcOffset: number, src: string) {
    const norm = url;
    const key = method + " " + norm + " @ " + file;
    if (seen.has(key)) return;
    seen.add(key);
    const line = src.slice(0, Math.max(0, srcOffset)).split("\n").length;
    calls.push({ method, url: norm, file: relative(ROOT, file), line, dynamic, raw: method + " " + norm });
  }

  function processFile(file: string) {
    const src = readFileSync(file, "utf8");
    // only our own API surface counts: relative paths or absolute /api...
    const isRelevant = (u: string) => u.startsWith("/") || u.startsWith("./") || u.startsWith("../");

    // fetch("...") or fetch(`...`) with optional {method: "POST"}
    const literalFetchRe = /fetch\(\s*([`'"'])((?:(?!\1).)*?)\1(?:\s*,\s*\{[^}]*?method:\s*[`'"']([A-Z]+)[`'"'])?/g;
    let m: RegExpExecArray | null;
    literalFetchRe.lastIndex = 0;
    while ((m = literalFetchRe.exec(src))) {
      const url = m[2];
      if (!isRelevant(url)) continue;
      const method = m[3] ?? "GET";
      if (url.includes("${")) {
        record(method, url, file, true, m.index, src);
      } else {
        const normUrl = url.replace(/api\//, "").replace(/^\/+/, "");
        record(method, "/" + normUrl, file, false, m.index, src);
      }
    }
    // template fetch with ${...} parts — split into static/dynamic
    const tplFetchRe = /fetch\(\s*`([^`]*)`/g;
    tplFetchRe.lastIndex = 0;
    while ((m = tplFetchRe.exec(src))) {
      const url = m[1];
      if (!isRelevant(url)) continue;
      const dynamic = url.includes("${");
      if (dynamic) {
        record("GET", url, file, true, m.index, src);
      } else {
        const normUrl = url.replace(/api\//, "").replace(/^\/+/, "");
        record("GET", "/" + normUrl, file, false, m.index, src);
      }
    }

    // axios-style apiClient.<verb>(url)
    const apiClientRe = /\bapiClient\.(get|post|put|patch|delete|head|options)\(\s*([`'"'])((?:(?!\2).)*?)\2/gi;
    apiClientRe.lastIndex = 0;
    while ((m = apiClientRe.exec(src))) {
      const method = m[1].toUpperCase();
      const url = m[3];
      if (!isRelevant(url)) continue;
      const isTpl = m[2] === "`";
      const dynamic = isTpl && url.includes("${");
      if (dynamic) {
        record(method, url, file, true, m.index, src);
      } else {
        const normUrl = url
          .replace(/\$\{[^}]*\}/g, "*")
          .replace(/api\//, "")
          .replace(/^\/+/, "");
        record(method, "/" + normUrl, file, false, m.index, src);
      }
    }

    // useApi / useApiResource hooks
    const hookRe = /useApi(?:Resource)?\(\s*([`'"'])((?:(?!\1).)*?)\1/g;
    hookRe.lastIndex = 0;
    while ((m = hookRe.exec(src))) {
      const url = m[2];
      if (!isRelevant(url)) continue;
      record("GET", url, file, m[1] === "`" && url.includes("${"), m.index, src);
    }

    outOfScope.serverActionExports += (src.match(/["']use server["']/g) ?? []).length;
    outOfScope.websocketClients += (src.match(/new\s+WebSocket\(/g) ?? []).length;
    outOfScope.emitCalls += (src.match(/\.emit\(\s*[`"']/g) ?? []).length;
  }

  const srcRoot = join(ROOT, "src");
  const walk = (dir: string) => {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      if (name === "node_modules" || name === ".next" || name.startsWith(".")) continue;
      const full = join(dir, name);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        // skip the api tree (those are route handlers, not callers)
        const rel = relative(ROOT, full);
        if (rel.startsWith("src/app/api")) continue;
        walk(full);
      } else if (/\.(tsx?|jsx?|mjs)$/.test(name)) {
        processFile(full);
      }
    }
  };
  walk(srcRoot);

  return { calls, outOfScope };
}

// - matching ------------------------------------------------------------------
function matchAll(routes: BackendRoute[], calls: FrontendCall[], outOfScope: OutOfScope) {
  const matched: WiringReport["matched"] = [];
  const methodMismatches: WiringReport["methodMismatches"] = [];
  const dynamicParameterMatches: WiringReport["dynamicParameterMatches"] = [];
  const unresolvable: WiringReport["unresolvable"] = [];

  const norm = (u: string) => u.replace(/^\/?api\//, "").replace(/^\/+/, "").replace(/\/+$/, "");
  const byPath = new Map<string, BackendRoute>();
  for (const r of routes) {
    const key = r.path === "" ? "" : r.path.replace(/\/+$/, "");
    if (!byPath.has(key)) byPath.set(key, r);
  }

  const lookup = (url: string): { route: BackendRoute; paramHit: boolean } | null => {
    const clean = url.split("?")[0].replace(/\/+$/, "");
    let hit = byPath.get(clean);
    if (hit) return { route: hit, paramHit: hit.isDynamic && !clean.includes("[") };
    // wildcard match against [param] segments
    const segs = clean.split("/").filter(Boolean);
    for (const cand of byPath.values()) {
      const candSegs = cand.path.replace(/\/+$/, "").split("/").filter(Boolean);
      if (candSegs.length !== segs.length) continue;
      let ok = true;
      for (let i = 0; i < candSegs.length; i++) {
        const cs = candSegs[i];
        if (cs.startsWith("[") && cs.endsWith("]")) continue;
        if (cs === "*" || segs[i] === "*") continue;
        if (cs !== segs[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return { route: cand, paramHit: cand.isDynamic };
    }
    return null;
  };

  const referencedPaths = new Set<string>();

  for (const call of calls) {
    if (call.dynamic) {
      unresolvable.push({ call: call.raw, method: call.method, url: call.url, file: call.file, line: call.line, raw: call.raw });
      continue;
    }
    const clean = norm(call.url.split("?")[0]);
    const hit = lookup("/" + clean);
    if (!hit) continue;
    referencedPaths.add(hit.route.path.replace(/\/+$/, ""));
    const { route, paramHit } = hit;
    if (paramHit) dynamicParameterMatches.push({ call: call.raw, method: call.method, url: call.url, route: route.path });
    if (route.verbs.includes(call.method)) {
      matched.push({ call: call.raw, route: route.path, verbs: route.verbs });
    } else {
      methodMismatches.push({
        call: call.raw,
        method: call.method,
        url: call.url,
        file: call.file,
        line: call.line,
        route: route.path,
        verbs: route.verbs,
      });
    }
  }

  // unmatched frontend calls: static, relevant, matched nothing
  const unmatchedFrontendCalls = calls
    .filter((c) => !c.dynamic)
    .filter((c) => lookup("/" + norm(c.url.split("?")[0])) === null)
    .map((c) => ({ call: c.raw, method: c.method, url: c.url, file: c.file, line: c.line }));

  const unreferencedBackendRoutes = routes
    .filter((r) => {
      const key = r.path === "" ? "" : r.path.replace(/\/+$/, "");
      return !referencedPaths.has(key);
    })
    .map((r) => ({ path: r.path, file: relative(ROOT, r.file), verbs: r.verbs }));

  return {
    backendRouteCount: routes.length,
    frontendCallCount: calls.length,
    frontendDynamicCallCount: calls.filter((c) => c.dynamic).length,
    matched,
    unmatchedFrontendCalls,
    unreferencedBackendRoutes,
    methodMismatches,
    dynamicParameterMatches,
    unresolvable,
    outOfScope,
  };
}

// - main ----------------------------------------------------------------------
function main() {
  const routes = discoverBackendRoutes();
  const { calls, outOfScope } = discoverFrontendCalls();
  console.log("Discovered " + routes.length + " backend route files, " + calls.length + " frontend fetch/api calls.");

  const report = {
    generatedAt: new Date().toISOString(),
    ...matchAll(routes, calls, outOfScope),
    outOfScope,
  } as WiringReport;

  const outPath = join(ROOT, ".wiring-diff.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log("Wiring report written to " + relative(ROOT, outPath) + "\n");

  console.log("=== SUMMARY ===");
  console.log("Backend route files: " + report.backendRouteCount);
  console.log("Frontend calls:      " + report.frontendCallCount + " (" + report.frontendDynamicCallCount + " dynamic)");
  console.log("Matched:             " + report.matched.length);
  console.log("Method mismatches:   " + report.methodMismatches.length);
  console.log("Unmatched FE calls:  " + report.unmatchedFrontendCalls.length);
  console.log("Unreferenced routes: " + report.unreferencedBackendRoutes.length);
  console.log("Dynamic param hits:  " + report.dynamicParameterMatches.length);
  console.log("Unresolvable:        " + report.unresolvable.length);
  console.log("Out-of-scope: server actions=" + outOfScope.serverActionExports + ", websockets=" + outOfScope.websocketClients + ", emit=" + outOfScope.emitCalls);

  if (report.methodMismatches.length > 0) {
    console.log("\n=== METHOD MISMATCHES ===");
    for (const x of report.methodMismatches) console.log("  " + x.call + " -> " + x.route + " exports [" + x.verbs.join(",") + "]");
  }
  if (report.unmatchedFrontendCalls.length > 0) {
    console.log("\n=== UNMATCHED FRONTEND CALLS ===");
    for (const c of report.unmatchedFrontendCalls.slice(0, 40)) console.log("  " + c.method + " " + c.url + "  (" + c.file + ":" + c.line + ")");
    if (report.unmatchedFrontendCalls.length > 40) console.log("  ... and " + (report.unmatchedFrontendCalls.length - 40) + " more");
  }
  if (report.unreferencedBackendRoutes.length > 0) {
    console.log("\n=== UNREFERENCED BACKEND ROUTES (sample) ===");
    for (const r of report.unreferencedBackendRoutes.slice(0, 40)) console.log("  " + r.path + "  [" + r.verbs.join(",") + "]  (" + r.file + ")");
    if (report.unreferencedBackendRoutes.length > 40) console.log("  ... and " + (report.unreferencedBackendRoutes.length - 40) + " more");
  }
  if (report.unresolvable.length > 0) {
    console.log("\n=== UNRESOLVABLE (runtime-interpolated URLs) ===");
    for (const u of report.unresolvable.slice(0, 30)) console.log("  " + u.method + " " + u.url + "  (" + u.file + ":" + u.line + ")");
    if (report.unresolvable.length > 30) console.log("  ... and " + (report.unresolvable.length - 30) + " more");
  }
}

main();
