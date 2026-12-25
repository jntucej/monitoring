"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

export default function TpoDriveDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [drive, setDrive] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { load(); }, [id]);
  async function load() {
    if (!id) return;
    const r = await fetch(`/api/tpo/drives/${id}`);
    const j = await r.json();
    setDrive(j?.data?.drive ?? null);
  }
  async function updateStatus(status: string) {
    const r = await fetch(`/api/tpo/drives/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    const j = await r.json();
    setMsg(r.ok ? `Status → ${status}` : j?.message ?? "Failed");
    if (r.ok) load();
  }

  if (!drive) return <div style={{ padding: 24 }}>Loading…</div>;
  return (
    <div style={{ padding: 24 }}>
      <h1>{drive.company_name} — {drive.job_title}</h1>
      {msg && <p>{msg}</p>}
      <p>Status: <strong>{drive.status}</strong></p>
      <p>Employment: {drive.employment_type} · Package: {drive.package_min}–{drive.package_max} {drive.currency}</p>
      <p>Location: {drive.job_location} · Deadline: {drive.application_deadline}</p>
      <p>Batches: {drive.eligible_batches?.join(", ")} · Branches: {drive.eligible_branches?.join(", ")} · Depts: {drive.eligible_departments?.join(", ")}</p>
      <p>Min CGPA: {drive.min_cgpa} · Active backlogs allowed: {String(drive.active_backlogs_allowed)} · Historical: {String(drive.historical_backlogs_allowed)}</p>
      <div style={{ marginTop: 16 }}>
        <button onClick={() => updateStatus("PENDING_REVIEW")}>Submit for review</button>
        <button onClick={() => updateStatus("PUBLISHED")} style={{ marginLeft: 8 }}>Publish</button>
        <button onClick={() => updateStatus("CLOSED")} style={{ marginLeft: 8 }}>Close</button>
      </div>
    </div>
  );
}
