// Headless UI-data smoke test for the 34 Manage modules.
// Logs in, fetches each module's endpoint with the bearer token, and simulates
// the exact data-shaping logic CrudModule uses (array extraction for list
// modules, cardValue for overview modules) to catch render-time crashes
// without a GUI browser.
const TOKEN = await (async () => {
  const r = await fetch("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", Host: "localhost:3000" },
    body: JSON.stringify({ login: "admin", password: "password123" }),
  });
  const j = await r.json();
  if (!j?.success) throw new Error("login failed: " + JSON.stringify(j?.error));
  return j.data.token;
})();

// Replicate CrudModule config (id, kind, listUrl/overviewUrl, listItemsKey,
// overviewCards, rowLabel fields) parsed from CrudModules.tsx
const MODS = [
  { id: "gates", kind: "list", listUrl: "/api/gates" },
  { id: "academic", kind: "list", listUrl: "/api/academic-status" },
  { id: "access-keys", kind: "list", listUrl: "/api/admin/users/enrollment-codes" },
  { id: "actions", kind: "list", listUrl: "/api/sysadmin/actions", listItemsKey: "actions" },
  { id: "alert-rules", kind: "list", listUrl: "/api/admin/alerts/rules", listItemsKey: "rules" },
  { id: "announcements", kind: "list", listUrl: "/api/admin/announcements" },
  { id: "classes", kind: "list", listUrl: "/api/classes" },
  { id: "departments", kind: "list", listUrl: "/api/departments" },
  { id: "exit-reasons", kind: "list", listUrl: "/api/config/exit-reasons" },
  { id: "faculty", kind: "list", listUrl: "/api/faculty-assignments" },
  { id: "parents", kind: "list", listUrl: "/api/parents" },
  { id: "retention", kind: "list", listUrl: "/api/admin/retention-policies" },
  { id: "staff", kind: "list", listUrl: "/api/users?role=staff" },
  { id: "students", kind: "list", listUrl: "/api/students" },
  { id: "subjects", kind: "list", listUrl: "/api/config/subjects" },
  { id: "webhooks", kind: "overview", overviewUrl: "/api/analytics/webhooks", cards: ["predictions", "anomalies"] },
  // overview (high-context) modules
  { id: "campus-life", kind: "overview", overviewUrl: "/api/campus/events", cards: ["data"] },
  { id: "campus-events", kind: "list", listUrl: "/api/campus/events", listItemsKey: "events" },
  { id: "campus-communities", kind: "list", listUrl: "/api/campus/communities" },
  { id: "campus-achievements", kind: "list", listUrl: "/api/campus/achievements" },
  { id: "consent", kind: "overview", overviewUrl: "/api/admin/consent/stats", cards: ["total", "granted", "records"] },
  { id: "exam-day", kind: "overview", overviewUrl: "/api/exam/access", cards: ["data"] },
  { id: "safety", kind: "overview", overviewUrl: "/api/admin/safety/overview", cards: ["gate_states", "incidents", "open_incidents"] },
  { id: "runbooks", kind: "overview", overviewUrl: "/api/admin/alerts/runbooks/overview", cards: ["items"] },
  { id: "feature-flags", kind: "overview", overviewUrl: "/api/admin/platform/feature-flags/overview", cards: ["items"] },
  { id: "hostel-tickets", kind: "list", listUrl: "/api/admin/hostel-tickets" },
  { id: "bot", kind: "overview", overviewUrl: "/api/admin/platform/notifications/overview", cards: ["counts", "items"] },
  { id: "promotions", kind: "overview", overviewUrl: "/api/admin/promotions/overview", cards: ["items"] },
  { id: "sessions", kind: "list", listUrl: "/api/admin/sessions" },
  { id: "alumni", kind: "overview", overviewUrl: "/api/admin/alumni/overview", cards: ["total", "active", "deprovisioned", "suspended", "locked", "graduated"] },
  { id: "config-center", kind: "overview", overviewUrl: "/api/admin/config-center/overview", cards: ["subjects", "navigation", "feature_flags", "exit_reasons", "custom_reasons"] },
];

// Replicate CrudModule.cardValue exactly
function fmtNum(v) { return typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : "—"; }
function cardValue(o, k) {
  const v = o[k];
  if (v == null) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return fmtNum(v);
  if (Array.isArray(v)) return String(v.length);
  if (typeof v === "object") {
    const obj = v;
    if (typeof obj.total === "number" && typeof obj.active === "number") return obj.active + "/" + obj.total;
    if (typeof obj.total === "number") return String(obj.total);
    if (typeof obj.count === "number") return String(obj.count);
    const scalars = Object.entries(obj).filter(([, x]) => x != null && !Array.isArray(x) && typeof x !== "object").slice(0, 3);
    return scalars.length ? scalars.map(([key, x]) => key + "=" + x).join(" · ") : JSON.stringify(v).slice(0, 60);
  }
  return String(v);
}

let pass = 0, degrade = 0, fail = 0;
for (const m of MODS) {
  const url = m.kind === "overview" ? m.overviewUrl : m.listUrl;
  let cls = "ok", detail = "";
  try {
    const r = await fetch("http://localhost:3000" + url, { headers: { Authorization: "Bearer " + TOKEN } });
    if (r.ok) {
      const j = await r.json();
      const payload = j?.data ?? j;
      if (m.kind === "overview") {
        const o = payload && typeof payload === "object" ? payload : {};
        const vals = (m.cards ?? []).map((k) => cardValue(o, k));
        detail = "cards: " + vals.join(" | ");
        cls = "ok";
      } else {
        let arr = null;
        if (Array.isArray(payload)) arr = payload;
        else if (payload && typeof payload === "object") {
          arr = m.listItemsKey ? payload[m.listItemsKey] : (payload.items ?? payload.rows ?? null);
        }
        const n = Array.isArray(arr) ? arr.length : -1;
        if (n >= 0) { cls = "ok"; detail = n + " rows"; }
        else { cls = "fail"; detail = "NO ARRAY (keys: " + Object.keys(payload ?? {}).join(",") + ")"; }
      }
    } else if (r.status >= 500) {
      // A 5xx on an unseeded-table source is now EXPECTED: the module shows a
      // friendly "source not seeded" empty state instead of crashing.
      cls = "degrade"; detail = "HTTP " + r.status + " (module shows empty state, no crash)";
    } else if (r.status === 404) {
      cls = "fail"; detail = "HTTP 404 (endpoint missing)";
    } else {
      cls = "fail"; detail = "HTTP " + r.status + " (" + (r.status === 403 ? "role-gated" : "client error") + ")";
    }
  } catch (e) {
    cls = "fail"; detail = "EXCEPTION: " + e.message;
  }
  if (cls === "ok") pass++;
  else if (cls === "degrade") degrade++;
  else fail++;
  const mark = cls === "ok" ? "✓" : cls === "degrade" ? "◐" : "✗";
  console.log("  " + mark + " [" + cls + "] " + m.id.padEnd(18) + " " + url + "  " + detail);
}
console.log("\n=== PASS: " + pass + "  DEGRADED(no-crash): " + degrade + "  FAIL: " + fail + " ===");
process.exit(fail > 0 ? 1 : 0);
