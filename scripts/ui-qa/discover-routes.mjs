// scripts/ui-qa/discover-routes.mjs
// CEJOS UI QA — Discovery: Inventory all application routes and role-specific pages.
// Output: scripts/ui-qa/evidence/route-inventory.json
import fs from "node:fs";
import path from "node:path";

const APP_DIR = path.join(process.cwd(), "src/app");
const OUT_DIR = path.join(process.cwd(), "scripts/ui-qa/evidence");
const OUT_FILE = path.join(OUT_DIR, "route-inventory.json");

function isRouteGroup(dir) {
  return dir.startsWith("(") && dir.endsWith(")");
}

function isDynamic(dir) {
  return dir.startsWith("[") && dir.endsWith("]");
}

function walk(dir, routePrefix, routes) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // Skip API routes (they're backend, not UI pages)
      if (entry.name === "api") continue;
      const newPrefix = isRouteGroup(entry.name)
        ? routePrefix // route groups don't add to URL path
        : routePrefix + "/" + entry.name;
      walk(fullPath, newPrefix, routes);
    } else if (entry.name === "page.tsx") {
      routes.push({
        route: routePrefix || "/",
        file: fullPath,
        isDynamic: routePrefix.includes("[") || routePrefix.includes("("),
      });
    }
  }
}

const routes = [];
walk(APP_DIR, "", routes);

// Sort routes for readability
routes.sort((a, b) => a.route.localeCompare(b.route));

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(
  OUT_FILE,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      totalRoutes: routes.length,
      routes,
    },
    null,
    2
  )
);

console.log(`Discovered ${routes.length} UI routes. Written to ${OUT_FILE}`);
