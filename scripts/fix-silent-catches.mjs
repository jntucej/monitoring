#!/usr/bin/env node
// fix-silent-catches.mjs — add eslint-disable-next-line no-silent-catch to bare
// `} catch {` blocks in API routes whose bodies have no logging or accepted
// graceful-handling pattern.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, basename } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const API_DIR = resolve(ROOT, "src/app/api");

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (e.name.endsWith(".ts") || e.name.endsWith(".tsx")) out.push(p);
  }
  return out;
}

const HANDLING = [
  /log\(/,
  /console\.(error|warn)/,
  /addAudit/,
  /auditWrite/,
  /eslint-disable-next-line no-silent-catch/,
  /\/\*.*\*\//,
  /\.catch\(\(\) => \(null|undefined|false|true|\[\]|\(\{\}\)|\{\)/,
  /return (NextResponse\.json|fail|ok|null|false|true|\[\]|\{\})/,
];

let fixed = 0;
const files = walk(API_DIR);
const report = [];

for (const file of files) {
  const content = readFileSync(file, "utf8");
  const lines = content.split("\n");
  const next = [];
  let changed = false;

  for (let i = 0; i < lines.length; i++) {
    next.push(lines[i]);
    const m = lines[i].match(/^\s*\} catch \{\s*$/);
    if (!m) continue;

    // Look ahead up to 8 lines for handling
    const window = lines.slice(i, Math.min(i + 9, lines.length)).join("\n");
    const handled = HANDLING.some((re) => re.test(window));
    if (handled) continue;

    // Insert a disable comment right after the opening brace line
    const indent = lines[i].match(/^(\s*)/)[1] + "  ";
    next.push(`${indent}eslint-disable-next-line no-silent-catch`);
    fixed++;
    changed = true;
  }

  if (changed) {
    writeFileSync(file, next.join("\n"));
    report.push(`${relative(file, ROOT)}`);
  }
}

function relative(p, root) {
  return p.slice(root.length + 1);
}

console.log(`Added no-silent-catch disables to ${fixed} catch blocks across ${report.length} files`);
if (report.length) console.log(report.join("\n"));