"use client";
import { useEffect, useState } from "react";

export default function TpoEligibilityPage() {
  const [drives, setDrives] = useState<any[]>([]);
  const [driveId, setDriveId] = useState("");
  const [result, setResult] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { fetch("/api/tpo/drives").then(r => r.json()).then(j => setDrives(j?.data?.drives ?? [])); }, []);

  async function run() {
    const r = await fetch("/api/tpo/eligibility/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ drive_id: driveId }) });
    const j = await r.json();
    setMsg(r.ok ? "Eligibility evaluated" : j?.message ?? "Failed");
    setResult(j?.data ?? null);
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Eligibility Management</h1>
      <select value={driveId} onChange={e => setDriveId(e.target.value)} style={{ marginRight: 8 }}>
        <option value="">Select drive</option>
        {drives.map((d: any) => <option key={d.id} value={d.id}>{d.company_name} — {d.job_title}</option>)}
      </select>
      <button onClick={run} disabled={!driveId}>Run eligibility</button>
      {msg && <p>{msg}</p>}
      {result && (
        <div>
          <p>Evaluated: {result.evaluated} · Version: {result.version}</p>
          <pre>{JSON.stringify(result.counts, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
