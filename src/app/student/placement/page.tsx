"use client";
import { useEffect, useState } from "react";

export default function StudentPlacementPage() {
  const [drives, setDrives] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"new" | "eligible" | "applied" | "history">("new");

  useEffect(() => {
    (async () => {
      try {
        const [d, a] = await Promise.all([
          fetch("/api/tpo/drives").then(r => r.json()),
          fetch("/api/tpo/applications").then(r => r.json()),
        ]);
        setDrives(d?.data?.drives?.filter((x: any) => x.status === "PUBLISHED") ?? []);
        setApps(a?.data?.applications ?? []);
      } catch (e: any) { setError(e?.message ?? "failed"); }
    })();
  }, []);

  async function apply(driveId: string) {
    const r = await fetch("/api/tpo/applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ drive_id: driveId }) });
    const j = await r.json();
    if (!r.ok) { alert(j?.message ?? "apply failed"); return; }
    setApps(prev => [...prev, j.data.application]);
  }

  async function openExternal(driveId: string, url: string) {
    await fetch("/api/tpo/applications/external-open", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drive_id: driveId }),
    });
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function markStarted(appId: string) {
    await fetch(`/api/tpo/applications/${appId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "mark_started" }) });
  }

  const now = new Date();
  const newDrives = drives.filter(d => !apps.some(a => a.drive_id === d.id));
  const appliedDrives = drives.filter(d => apps.some(a => a.drive_id === d.id));
  const upcoming = drives.filter(d => d.application_deadline && new Date(d.application_deadline) >= now).sort((a, b) => new Date(a.application_deadline).getTime() - new Date(b.application_deadline).getTime());

  return (
    <div style={{ padding: 24 }}>
      <h1>Placement Opportunities</h1>
      {error && <p style={{ color: "red" }}>{error}</p>}
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button onClick={() => setView("new")}>New</button>
        <button onClick={() => setView("eligible")}>Eligible</button>
        <button onClick={() => setView("applied")}>Applied</button>
        <button onClick={() => setView("history")}>History</button>
      </div>

      {view === "new" && (
        <div>
          <h2>New Placement Opportunities</h2>
          <ul>
            {newDrives.map(d => (
              <li key={d.id} style={{ marginBottom: 16, borderBottom: "1px solid #eee", paddingBottom: 12 }}>
                <strong>{d.company_name} — {d.job_title}</strong><br />
                Package: {d.package_min}–{d.package_max} {d.currency} · Batch: {d.eligible_batches?.join(", ")} · Deadline: {d.application_deadline}<br />
                <a href={`/student/placement/${d.id}`}>[VIEW DETAILS]</a>
                {d.application_url
                  ? <span style={{ marginLeft: 8 }}><button onClick={() => openExternal(d.id, d.application_url)}>APPLY NOW (External)</button></span>
                  : (Array.isArray(d.application_form_fields?.fields) && d.application_form_fields.fields.length > 0
                      ? <span style={{ marginLeft: 8 }}><button onClick={() => apply(d.id)}>APPLY NOW (Internal)</button></span>
                      : <span style={{ marginLeft: 8, color: "#666", fontSize: 12 }}>No application method configured</span>)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {view === "eligible" && (
        <div>
          <h2>Eligible Opportunities</h2>
          <ul>
            {drives.map(d => (
              <li key={d.id} style={{ marginBottom: 16, borderBottom: "1px solid #eee", paddingBottom: 12 }}>
                <strong>{d.company_name} — {d.job_title}</strong><br />
                Package: {d.package_min}–{d.package_max} {d.currency} · Deadline: {d.application_deadline}<br />
                <a href={`/student/placement/${d.id}`}>[VIEW DETAILS]</a>
                {d.application_url && <span style={{ marginLeft: 8 }}><button onClick={() => openExternal(d.id, d.application_url)}>APPLY NOW (External)</button></span>}
                {!d.application_url && (Array.isArray(d.application_form_fields?.fields) && d.application_form_fields.fields.length > 0 ? <span style={{ marginLeft: 8 }}><button onClick={() => apply(d.id)}>APPLY NOW (Internal)</button></span> : <span style={{ marginLeft: 8, color: "#666", fontSize: 12 }}>No application method</span>)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {view === "applied" && (
        <div>
          <h2>Applied Opportunities</h2>
          <ul>
            {appliedDrives.map(d => {
              const app = apps.find(a => a.drive_id === d.id);
              return (
                <li key={d.id} style={{ marginBottom: 12 }}>
                  <strong>{d.company_name} — {d.job_title}</strong> — Status: {app?.status}<br />
                  {app?.status === "NOT_APPLIED" && <button onClick={() => apply(d.id)}>Apply Now</button>}
                  {app?.status === "APPLICATION_STARTED" && <button onClick={() => markStarted(app.id)}>Continue Applying</button>}
                  {d.application_url && <button onClick={() => openExternal(app.id, d.application_url)} style={{ marginLeft: 8 }}>External Apply</button>}
                  <p style={{ fontSize: 12, color: "#666" }}>Opening an external link does not mark the application as submitted.</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {view === "history" && (
        <div>
          <h2>Application History</h2>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Applied at</th><th>External opened</th></tr></thead>
            <tbody>
              {apps.map(a => (
                <tr key={a.id}>
                  <td>{a.company_name}</td>
                  <td>{a.job_title}</td>
                  <td>{a.status}</td>
                  <td>{a.applied_at ?? "—"}</td>
                  <td>{a.external_link_opened_at ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 style={{ marginTop: 24 }}>Upcoming Deadlines</h2>
      <ul>{upcoming.slice(0, 5).map(d => <li key={d.id}>{d.company_name} — {d.job_title} ({d.application_deadline})</li>)}</ul>
    </div>
  );
}
