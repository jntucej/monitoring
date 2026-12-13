#!/usr/bin/env node
/**
 * One-shot codemod: wrap every /api/v1/identity route handler in withIamAuth().
 *
 * Run once from the repo root, then delete or keep for reference. Refuses to
 * run twice (it looks for an existing withIamAuth import and stops).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = "src/app/api/v1/identity";

const PERMS = {
  "route.ts": { GET: "view_users" },
  "audit/events/route.ts": { GET: "view_audit" },
  "audit/events/[id]/route.ts": { GET: "view_audit" },
  "audit/export/route.ts": { GET: "export_audit" },
  "auth/config/route.ts": { GET: "manage_settings" },
  "auth/identity/match/route.ts": { POST: "manage_sso" },
  "auth/logout/route.ts": { POST: null },
  "auth/providers/route.ts": { GET: "view_providers" },
  "auth/session/route.ts": { GET: null },
  "dashboard/activity/route.ts": { GET: "view_users" },
  "dashboard/security/route.ts": { GET: "view_users" },
  "dashboard/summary/route.ts": { GET: "view_users" },
  "permissions/route.ts": { GET: "view_users" },
  "providers/[id]/disable/route.ts": { POST: "manage_sso" },
  "providers/[id]/enable/route.ts": { POST: "manage_sso" },
  "providers/[id]/route.ts": { GET: "view_providers", PATCH: "manage_sso" },
  "providers/[id]/test-connection/route.ts": { POST: "diagnostics" },
  "providers/[id]/validate/route.ts": { POST: "diagnostics" },
  "providers/route.ts": { GET: "view_providers" },
  "provisioning/bulk-update/commit/route.ts": { POST: "manage_users" },
  "provisioning/bulk-update/preview/route.ts": { POST: "manage_users" },
  "provisioning/imports/[id]/errors/route.ts": { GET: "view_users" },
  "provisioning/imports/[id]/route.ts": { GET: "view_users" },
  "provisioning/imports/commit/route.ts": { POST: "manage_imports" },
  "provisioning/imports/preview/route.ts": { POST: "manage_imports" },
  "provisioning/imports/route.ts": { GET: "view_users" },
  "provisioning/imports/validate/route.ts": { POST: "manage_imports" },
  "provisioning/sync/commit/route.ts": { POST: "manage_users" },
  "provisioning/sync/preview/route.ts": { POST: "manage_users" },
  "roles/[id]/permissions/route.ts": {
    GET: "view_users",
    POST: "manage_permissions",
    DELETE: "manage_permissions",
    PUT: "manage_permissions",
  },
  "roles/[id]/route.ts": { GET: "view_users", PATCH: "manage_roles" },
  "roles/[id]/users/route.ts": { GET: "view_users" },
  "roles/route.ts": { GET: "view_users", POST: "manage_roles" },
  "sessions/[id]/route.ts": { GET: "view_sessions", POST: "revoke_sessions" },
  "sessions/revoke-all/route.ts": { POST: "revoke_sessions" },
  "sessions/route.ts": { GET: "view_sessions" },
  "settings/route.ts": { GET: "manage_settings" },
  "users/[id]/activate/route.ts": { POST: "manage_users" },
  "users/[id]/deactivate/route.ts": { POST: "manage_users" },
  "users/[id]/identities/[identityId]/route.ts": { DELETE: "manage_users" },
  "users/[id]/identities/link/route.ts": { POST: "manage_users" },
  "users/[id]/identities/route.ts": { GET: "view_users" },
  "users/[id]/roles/[roleId]/route.ts": { DELETE: "manage_users" },  "users/[id]/roles/route.ts": { GET: "view_users", POST: "manage_users" },
  "users/[id]/route.ts": { GET: "view_users", PATCH: "manage_users" },
  "users/[id]/suspend/route.ts": { POST: "manage_users" },
  "users/[id]/sessions/revoke/route.ts": { POST: "revoke_sessions" },
  "users/[id]/sessions/route.ts": { GET: "view_sessions" },
  "users/route.ts": { GET: "view_users", POST: "provision_users" },
};

const PUBLIC = new Set(["auth/login/mock/route.ts", "auth/oidc/callback/route.ts"]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : entry.name === "route.ts" ? [full] : [];
  });
}

const files = walk(ROOT);
const seen = new Set();
let changed = 0;

for (const file of files) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  if (PUBLIC.has(rel)) continue;
  const spec = PERMS[rel];
  if (!spec) throw new Error(`No permission mapping for ${rel}`);
  seen.add(rel);

  let src = fs.readFileSync(file, "utf8");
  if (src.includes("withIamAuth")) continue; // already wrapped by an earlier run

  const exports = [];
  for (const [method, permission] of Object.entries(spec)) {
    const needle = `export async function ${method}(`;
    if (!src.includes(needle)) throw new Error(`Missing ${method} in ${rel}`);
    src = src.replace(needle, `async function handle${method}(`);
    const permissionArg = permission === null ? "null" : JSON.stringify(permission);
    exports.push(`export const ${method} = withIamAuth(${permissionArg}, handle${method});`);
  }

  src = `import { withIamAuth } from "@/lib/identity/authz";\n` + src;
  src = src.replace(/\s*$/, "\n") + "\n" + exports.join("\n") + "\n";

  fs.writeFileSync(file, src);
  changed++;
}

const unmapped = Object.keys(PERMS).filter((rel) => !seen.has(rel));
if (unmapped.length) throw new Error(`Mapped but not found: ${unmapped.join(", ")}`);

console.log(`wrapped ${changed} route files (${files.length} total, ${PUBLIC.size} public)`);
