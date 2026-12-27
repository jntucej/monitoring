const { readdirSync, statSync, readFileSync, writeFileSync } = require("fs");
const { join } = require("path");

const API_ROOT = "src/app/api";
const results = [];

function walk(dir, prefix) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full, prefix + "/" + entry);
    } else if (entry === "route.ts" || entry === "route.tsx") {
      const content = readFileSync(full, "utf-8");
      const methods = [];
      for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
        if (new RegExp("export\\s+(async\\s+)?function\\s+" + m + "\\b").test(content) ||
            new RegExp("export\\s+const\\s+" + m + "\\b").test(content)) {
          methods.push(m);
        }
      }
      if (methods.length > 0) {
        results.push({
          path: prefix.replace(/\/route$/, "") || "/",
          methods,
          file: full,
        });
      }
    }
  }
}

walk(API_ROOT, "");

let md = "# CEJOS Endpoint Inventory\n\n";
md += "Generated: " + new Date().toISOString() + "\n";
md += "Total endpoints: " + results.length + "\n\n";
md += "| # | Path | Methods | File |\n";
md += "|---|------|---------|------|\n";
results.forEach((r, i) => {
  md += "| " + (i + 1) + " | `" + r.path + "` | " + r.methods.join(", ") + " | `" + r.file + "` |\n";
});

writeFileSync("docs/endpoint-inventory.md", md);
console.log("Generated inventory with " + results.length + " endpoints");
console.log("Written to docs/endpoint-inventory.md");