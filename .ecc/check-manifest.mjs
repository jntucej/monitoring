import fs from "fs";
const m = JSON.parse(fs.readFileSync("packages/sysadmin-console-kit/manifest/ia.json","utf8"));
const routes = [];
function walk(cats, prefix){ for (const c of cats||[]) { for (const p of c.pages||[]) { routes.push(p.href || (prefix+p.route)); } } }
walk(m.categories, "/sysadmin/");
const targets = ["/sysadmin/autopilot","/sysadmin/intelligence","/sysadmin/monitoring/metrics","/sysadmin/security/posture","/sysadmin/mess/today","/sysadmin/attendance/period-report","/sysadmin/assignments","/sysadmin/roles-hierarchy","/sysadmin/staff-import","/sysadmin/app-map"];
for (const t of targets) {
  console.log(t + ":", routes.includes(t) ? "IN MANIFEST" : "not exact");
}
console.log("\n--- routes containing intelligence ---");
console.log(routes.filter(r => r.includes("intelligence")).join("\n"));
console.log("\n--- routes containing autonomy/autopilot ---");
console.log(routes.filter(r => r.toLowerCase().includes("autopilot")||r.includes("autonomous")).join("\n"));
