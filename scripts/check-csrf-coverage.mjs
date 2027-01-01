// scripts/check-csrf-coverage.mjs — fail the build if a state-changing route
// ships without a CSRF / mutation-guard control.
//
// P2 hardening: a route counts as protected only when it either
//   * calls a guard factory (withMutationGuard / withAdminMutation /
//     withMessMutation / withIamMutation / withApiChain) that bakes in
//     assertCsrf, or
//   * imports assertCsrf/validateCsrf AND actually calls it (import alone
//     no longer passes — an import that is never invoked was the old
//     false-negative).
//
// Per-verb hardening: the scan resolves each exported verb's statement plus
// the local handler functions it references (transitively, depth 3). A file
// is no longer trusted just because *one* of its verbs is guarded — the old
// file-level scan missed `POST` in a route whose `GET` was wrapped, and
// `POST = withRateLimit(GuardedPOST)` chains that skip the guard entirely.
//
// Pre-auth and webhook routes are exempted by path; webhook secret checking is
// enforced by check-security.sh instead.
//
// Usage: node scripts/check-csrf-coverage.mjs   (wrapped by check-csrf-coverage.sh)

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
// Optional scan root (absolute, or relative to the repo) so the gate can be
// pointed at a fixture tree when proving it still catches a regression.
const API_DIR = resolve(ROOT, process.argv[2] ?? "src/app/api");

const EXEMPT_PATHS = [
  "auth/login",
  "auth/refresh",
  "auth/reset-password",
  "auth/bootstrap",
  "auth/logout",
  "auth/pin-change",
  "auth/pin-reset-self",
  "auth/passkey",
  "auth/_drill",
  "webhooks/sms",
  "webhooks/alertmanager",
  "api/cron/",
  "dev/contact",
  "device-push",
  "mobile/login",
  "mobile/",
  "sysadmin/drills",
  "telegram/webhook",
  // M2: /api/auth/lock is a pre-auth one-use token consumer (the HMAC lock
  // link in the privileged login alert is the only credential; rate-limited
  // per IP). /api/auth/step-up is a session token re-verification — the CSRF
  // check runs inside the withAuthorization chain of the destructive routes
  // it unlocks. Both are accepted exemptions.
  "auth/lock",
  "auth/step-up",
  // External MCP gateway (/api/mcp): machine-to-machine Bearer-token auth via
  // createAuthContext(token) — pure JWT, reads NO session cookies (verified:
  // src/lib/authContext.ts createAuthContext has no cookie handling). CSRF
  // protects session-cookie auth from cross-site request forgery; a Bearer-token
  // API requiring an explicit `Authorization: Bearer` header is inherently
  // CSRF-resistant because browsers never auto-attach that header. Same posture
  // as device-push / webhooks/* above. Write verbs are additionally denied at
  // the registry/gateway/service layers (read-only external boundary).
  "api/mcp",
  // Biometric machine boundary (/api/biometric/events, events/batch,
  // heartbeat, commands/ack): authenticated per request by a per-device
  // HMAC-SHA256 signature over method/path/timestamp/nonce/body with both a
  // timestamp window and a one-time nonce. Routes run with auth:"none" and
  // never consult cookies or user JWTs; browser admin routes share the
  // /api/biometric prefix but stay on auth:"user" + CSRF. See
  // src/lib/biometric/device-auth.ts. Browsers never auto-attach the
  // x-biometric-* headers, so this boundary is inherently CSRF-resistant.
  "api/biometric/",
];

const FACTORIES = [
  "withMutationGuard",
  "withAdminMutation",
  "withMessMutation",
  "withIamMutation",
  "withApiChain",
];

const CSRF_FNS = ["assertCsrf", "validateCsrf"];

/** Remove line and block comments while preserving string/template literals. */
function stripComments(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  let quote = null;
  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];
    if (quote) {
      out += ch;
      if (ch === "\\") {
        out += next ?? "";
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** Given an opening bracket index, return the index just past its match. */
function matchBracket(src, open) {
  const pairs = { "{": "}", "(": ")", "[": "]" };
  const stack = [];
  let quote = null;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === "\\") { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === stack[stack.length - 1]) {
      stack.pop();
      if (stack.length === 0) return i + 1;
    }
  }
  return src.length;
}

/** Statement extent for `export const VERB = <expr>;`. */
function exportStatement(src, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === "\\") { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if ("({[".includes(ch)) depth++;
    else if (")}]".includes(ch)) depth--;
    else if (ch === ";" && depth <= 0) return src.slice(start, i + 1);
  }
  return src.slice(start);
}

function isArrowWithBlock(src, from) {
  const k = src.indexOf("{", from);
  return k >= 0 && src.slice(from, k).trim() === "" ? k : -1;
}

/** Local function/arrow definitions keyed by name -> body text. */
function collectDefs(src) {
  const defs = new Map();
  const fnRe = /(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = fnRe.exec(src))) {
    const open = src.indexOf("(", m.index + m[0].length - 1);
    const afterParams = matchBracket(src, open);
    const brace = src.indexOf("{", afterParams);
    if (brace < 0) continue;
    defs.set(m[1], src.slice(brace, matchBracket(src, brace)));
  }
  const arrowRe =
    /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g;
  while ((m = arrowRe.exec(src))) {
    const brace = isArrowWithBlock(src, m.index + m[0].length);
    if (brace < 0) continue;
    defs.set(m[1], src.slice(brace, matchBracket(src, brace)));
  }
  return defs;
}

const IDENT = /\b([A-Za-z_$][\w$]*)\b/g;

/** Export text plus the bodies of local functions it references (depth 3). */
function resolveClosure(text, defs) {
  const seen = new Set();
  let combined = text;
  for (let depth = 0; depth < 3; depth++) {
    const names = new Set();
    let m;
    IDENT.lastIndex = 0;
    while ((m = IDENT.exec(combined))) names.add(m[1]);
    let added = false;
    for (const name of names) {
      if (seen.has(name) || !defs.has(name)) continue;
      seen.add(name);
      combined += "\n" + defs.get(name);
      added = true;
    }
    if (!added) break;
  }
  return combined;
}

function isExempt(path) {
  return EXEMPT_PATHS.some((p) => path.includes(p));
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (entry === "route.ts") out.push(full);
  }
  return out;
}

function findVerbs(src) {
  const re = /^export\s+(?:const|async\s+function|function)\s+(POST|PUT|PATCH|DELETE)\b/gm;
  const found = [];
  let m;
  while ((m = re.exec(src))) found.push({ verb: m[1], start: m.index, afterKeyword: m.index + m[0].length });
  return found;
}

const misses = [];
let scannedFiles = 0;
let scannedVerbs = 0;

for (const file of walk(API_DIR).sort()) {
  const rel = relative(ROOT, file);
  const label = rel.startsWith("..") ? file : rel;
  const raw = readFileSync(file, "utf8");
  const src = stripComments(raw);
  const verbs = findVerbs(src);
  if (verbs.length === 0) continue;
  scannedFiles++;
  scannedVerbs += verbs.length;
  if (isExempt(label)) continue;

  const defs = collectDefs(src);

  for (const { verb, start, afterKeyword } of verbs) {
    const isConst = /^export\s+const/.test(src.slice(start, afterKeyword));
    const block = isConst
      ? exportStatement(src, start)
      : resolveClosure(
          // `export [async] function VERB(…) { … }` — take the body.
          src.slice(start, matchBracket(src, src.indexOf("{", afterKeyword))),
          defs,
        );
    const text = resolveClosure(block, defs);

    const disabledCsrf = /\bcsrf\s*:\s*false\b/.test(text);
    const hasFactory = FACTORIES.some((f) => new RegExp(`\\b${f}\\s*\\(`).test(text));
    const hasCsrfCall = CSRF_FNS.some((f) => new RegExp(`\\b${f}\\s*\\(`).test(text));

    if (disabledCsrf && !hasCsrfCall) {
      misses.push(`${label} [${verb}] (csrf: false)`);
      continue;
    }
    if (!hasFactory && !hasCsrfCall) {
      misses.push(`${label} [${verb}]`);
    }
  }
}

if (misses.length > 0) {
  for (const miss of misses) console.log(`CSRF MISSING: ${miss}`);
  console.log("");
}
console.log(
  `Scanned ${scannedFiles} mutation routes (${scannedVerbs} state-changing verbs), skipped pre-auth/webhook exemptions.`,
);
if (misses.length > 0) {
  console.log("FAIL — one or more state-changing verbs have no CSRF control.");
  console.log("Fix: wrap in withMutationGuard(handler) or withAdminMutation(handler).");
  process.exit(1);
}
console.log("OK — every state-changing verb is CSRF-protected (or an accepted exemption).");
