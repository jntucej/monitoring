"use client";
import { useEffect, useState } from "react";

export default function TpoApplicationsPage() {
  const [drives, setDrives] = useState<any[]>([]);
  const [driveId, setDriveId] = useState("");
  const [applications, setApplications] = useState<any[]>([]);

  useEffect(() => { fetch("/api/tpo/drives").then(r => r.json()).then(j => setDrives(j?.data?.drives ?? [])); }, []);

  async function load() {
    if (!driveId) return;
    const r = await fetch(`/api/tpo/applications?drive_id=${driveId}`);
    const j = await r.json();
    setApplications(j?.data?.applications ?? []);
  }

  async function updateStatus(appId: string, status: string) {
    await fetch("/api/tpo/applications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: appId, status }) });
    load();
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Applications</h1>
      <select value={driveId} onChange={e => { setDriveId(e.target.value); load(); }} style={{ marginRight: 8 }}>
        <option value="">Select drive</option>
        {drives.map((d: any) => <option key={d.id} value={d.id}>{d.company_name} — {d.job_title}</option>)}
      </select>
      <table style={{ marginTop: 16, width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th>Student</th><th>Status</th><th>Applied at</th><th>Action</th></tr></thead>
        <tbody>
          {applications.map((a: any) => (
            <tr key={a.id}>
              <td>{a.name}</td>
              <td>{a.status}</td>
              <td>{a.applied_at}</td>
              <td>
                <select value={a.status} onChange={e => updateStatus(a.id, e.target.value)}>
                  {["APPLIED","SHORTLISTED","ASSESSMENT","INTERVIEW","SELECTED","REJECTED","WITHDRAWN"].map(st => <option key={st} value={st}>{st}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
