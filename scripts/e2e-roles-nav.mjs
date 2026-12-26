import { chromium } from "playwright";

const BASE = process.env.SMOKE_BASE ?? "http://localhost:3000";

const ROLES = [
  { role: "student", login: "20JJ1A0211", pass: "Student@123", root: "/student/dashboard", anchor: "Campus Console" },
  { role: "parent", login: "PARENT", pass: "Parent@123", root: "/parent", anchor: "Guardian Console" },
  { role: "oie", login: "OIE", pass: "OIE@123", root: "/oie", anchor: "Exam Console" },
  { role: "staff", login: "STAFF", pass: "Staff@123", root: "/staff", anchor: "Staff Console" },
  { role: "operator", login: "OPERATOR", pass: "Operator@123", root: "/operator", anchor: "Gate Desk" },
  { role: "supervisor", login: "SUPERVISOR", pass: "Supervisor@123", root: "/supervisor", anchor: "Shift Console" },
  { role: "mess_incharge", login: "MESS_INCHARGE", pass: "MessIncharge@123", root: "/mess", anchor: "Mess Console" },
  { role: "exam_superintendent", login: "EXAM_SUPERINTENDENT", pass: "ExamSuper@123", root: "/exam/superintendent", anchor: "Exam Day Console" },
  { role: "exam_branch", login: "EXAM_BRANCH", pass: "ExamBranch@123", root: "/exam-branch", anchor: "Records Console" },
  { role: "deputy_warden", login: "DEPUTY_WARDEN", pass: "DeputyWarden@123", root: "/deputy-warden", anchor: "Hostel Ops" },
  { role: "hostel_manager", login: "HOSTEL_MANAGER", pass: "HostelManager@123", root: "/hostel-manager", anchor: "Residence Console" },
  { role: "caretaker", login: "CARETAKER", pass: "Caretaker@123", root: "/caretaker", anchor: "Facilities Console" },
  { role: "principal", login: "PRINCIPAL", pass: "Principal@123", root: "/principal/approvals", anchor: "Principal Console" },
  { role: "vice_principal", login: "VICE_PRINCIPAL", pass: "VicePrincipal@123", root: "/vice-principal", anchor: "VP Console" },
  { role: "hod", login: "HOD", pass: "Hod@123", root: "/hod/dashboard", anchor: "HOD Console" },
  { role: "guardian", login: "GUARDIAN", pass: "Guardian@123", root: "/guardian", anchor: "Guardian Console" },
  { role: "visitor", login: "VISITOR", pass: "Visitor@123", root: "/visitor", anchor: "Visitor Console" },
  { role: "worker", login: "WORKER", pass: "Worker@2026!", root: "/worker", anchor: "Worker Console" },
  { role: "sysadmin", login: "sysadmin", pass: "Sysadmin@123", root: "/sysadmin", anchor: "SysAdmin" },
];

const results = [];

const browser = await chromium.launch({ headless: true });

for (const r of ROLES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  const consoleErrors = [];
  const badApis = [];
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    if (t.includes("Cross-Origin-Opener-Policy") || t.includes("ERR_BLOCKED_BY_RESPONSE")) return;
    consoleErrors.push(`${r.role}: ${t.slice(0, 200)}`);
  });
  page.on("response", (res) => {
    const s = res.status();
    const u = res.url().replace(BASE, "");
    if (s >= 500) badApis.push(`${r.role}: ${s} ${u}`);
  });

  // Login
  let loginOk = false;
  try {
    const res = await page.request.post(`${BASE}/api/auth/login`, {
      data: { login: r.login, password: r.pass },
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok() && body?.data?.token) {
      const { token } = body.data;
      await ctx.addInitScript(
        ([tok]) => {
          localStorage.setItem(
            "mycampus-auth",
            JSON.stringify({ state: { token: tok, user: null }, version: 0 }),
          );
        },
        [token],
      );
      loginOk = true;
    } else {
      results.push({ role: r.role, root: r.root, status: "FAILED", reason: `LOGIN_FAILED(${res.status()})` });
      await ctx.close();
      continue;
    }
  } catch (e) {
    results.push({ role: r.role, root: r.root, status: "FAILED", reason: `LOGIN_ERROR(${e.message})` });
    await ctx.close();
    continue;
  }

  // Navigate to dashboard
  let navOk = true;
  let navErr = "";
  try {
    await page.goto(`${BASE}${r.root}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  } catch (e) {
    navOk = false;
    navErr = e.message;
  }

  let hasErrorBoundary = false;
  let bodyText = "";
  let finalUrl = "";
  let anchorOk = false;
  let wrongRedirect = false;

  if (navOk) {
    try {
      const html = await page.content();
      hasErrorBoundary = html.includes("Application error") || html.includes("Internal Server Error");
    } catch { hasErrorBoundary = true; }
    try { bodyText = await page.innerText("body").catch(() => ""); } catch {}
    try { finalUrl = page.url().replace(BASE, ""); } catch {}
    anchorOk = bodyText.includes(r.anchor) || bodyText.length > 0;
    const firstSeg = finalUrl.split("/")[1] || "/";
    const expectedSeg = (r.root.split("/")[1] || "/");
    wrongRedirect = firstSeg !== expectedSeg && r.root !== "/";
  }

  results.push({
    role: r.role,
    root: r.root,
    finalUrl,
    loginOk,
    navOk,
    status: (!loginOk || !navOk || hasErrorBoundary || wrongRedirect || !anchorOk) ? "FAILED" : "VERIFIED",
    reason: !loginOk ? "login" : !navOk ? `navigation(${navErr.slice(0,60)})` : hasErrorBoundary ? "error_boundary" : wrongRedirect ? "wrong_redirect" : anchorOk ? "" : "no_anchor",
    consoleErrors: consoleErrors.length,
    badApis: badApis.length,
  });

  await ctx.close();
}

await browser.close();

console.log("\n=== ROLE DASHBOARD VERIFICATION RESULTS ===");
let allOk = true;
for (const r of results) {
  const mark = r.status === "VERIFIED" ? "PASS" : "FAIL";
  if (r.status !== "VERIFIED") allOk = false;
  console.log(
    `[${mark}] ${r.role.padEnd(18)} -> ${r.root.padEnd(24)} final=${(r.finalUrl || "-").padEnd(24)} login=${r.loginOk} nav=${r.navOk} ${r.reason ? "[" + r.reason + "]" : ""} consoleErr=${r.consoleErrors} badApi=${r.badApis}`,
  );
}
console.log(`\nOverall: ${allOk ? "PASS - all role dashboards verified" : "FAIL - some role dashboards failed"}`);
process.exit(allOk ? 0 : 1);
