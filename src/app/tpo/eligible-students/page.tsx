"use client";
import { useEffect, useState } from "react";

export default function TpoEligibleStudentsPage() {
  const [drives, setDrives] = useState<any[]>([]);
  const [driveId, setDriveId] = useState("");
  const [students, setStudents] = useState<any[]>([]);
  const [status, setStatus] = useState("ALL");
  const [branch, setBranch] = useState("");
  const [batch, setBatch] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => { fetch("/api/tpo/drives").then(r => r.json()).then(j => setDrives(j?.data?.drives ?? [])); }, []);

  async function load() {
    if (!driveId) return;
    const q = new URLSearchParams({ drive_id: driveId });
    if (status !== "ALL") q.set("status", status);
    if (branch) q.set("branch", branch);
    if (batch) q.set("batch", batch);
    const r = await fetch(`/api/tpo/eligibility/students?${q.toString()}`);
    const j = await r.json();
    setStudents(j?.data?.evaluations ?? []);
  }

  useEffect(() => { load(); }, [driveId, status, branch, batch]);

  async function override(evaluationId: string, newStatus: string) {
    const reason = window.prompt("Mandatory reason for manual override:");
    if (!reason) return;
    const r = await fetch("/api/tpo/eligibility/overrides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evaluation_id: evaluationId, new_status: newStatus, reason }),
    });
    setMessage(r.ok ? "Override applied" : "Override failed");
    if (r.ok) load();
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Eligible Students</h1>
      <p>Inspect per-student rule results; any override requires a mandatory reason and is audit-recorded.</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <select value={driveId} onChange={e => setDriveId(e.target.value)}>
          <option value="">Select drive</option>
          {drives.map((d: any) => <option key={d.id} value={d.id}>{d.company_name} — {d.job_title}</option>)}
        </select>
        <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="ALL">All statuses</option>
          <option value="ELIGIBLE">Eligible</option>
          <option value="NOT_ELIGIBLE">Not eligible</option>
          <option value="REVIEW_REQUIRED">Review required</option>
          <option value="DATA_UNAVAILABLE">Data unavailable</option>
        </select>
        <input placeholder="Branch" value={branch} onChange={e => setBranch(e.target.value)} />
        <input placeholder="Batch (graduation year)" value={batch} onChange={e => setBatch(e.target.value)} />
        <button onClick={load}>Filter</button>
      </div>
      {message && <p>{message}</p>}
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th>Student</th><th>Roll</th><th>Status</th><th>Branch</th><th>Batch</th><th>Reasons</th><th>Override</th></tr></thead>
        <tbody>
          {students.map((s: any) => (
            <tr key={s.id}>
              <td>{s.student_id}</td>
              <td>{s.roll ?? s.student_id}</td>
              <td>{s.status}</td>
              <td>{s.branch ?? ""}</td>
              <td>{s.graduation_year ?? ""}</td>
              <td>{(s.failure_reasons ?? []).join("; ")}</td>
              <td>
                <select defaultValue={s.status} onChange={e => override(s.id, e.target.value)}>
                  <option value="ELIGIBLE">ELIGIBLE</option>
                  <option value="NOT_ELIGIBLE">NOT_ELIGIBLE</option>
                  <option value="REVIEW_REQUIRED">REVIEW_REQUIRED</option>
                  <option value="DATA_UNAVAILABLE">DATA_UNAVAILABLE</option>
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

