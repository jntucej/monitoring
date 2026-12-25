"use client";
import { useEffect, useState } from "react";

export default function TpoCircularsPage() {
  const [drives, setDrives] = useState<any[]>([]);
  const [driveId, setDriveId] = useState("");
  const [fileName, setFileName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { fetch("/api/tpo/drives").then(r => r.json()).then(j => setDrives(j?.data?.drives ?? [])); }, []);

  async function upload() {
    const input = document.querySelector('input[type=file]') as HTMLInputElement | null;
    const f = input?.files?.[0];
    if (!f) return;
    const arrayBuffer = await f.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    const fileData = btoa(binary);

    const r = await fetch(`/api/tpo/drives/${driveId}/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drive_id: driveId, file_name: f.name, file_type: f.type ?? "application/pdf", file_size_bytes: f.size, fileData }),
    });
    const j = await r.json();
    setMsg(r.ok ? "Document uploaded, extraction started" : j?.message ?? "Failed");
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Circular &amp; Document Processing</h1>
      {msg && <p>{msg}</p>}
      <select value={driveId} onChange={e => setDriveId(e.target.value)} style={{ marginRight: 8 }}>
        <option value="">Select drive</option>
        {drives.map((d: any) => <option key={d.id} value={d.id}>{d.company_name} — {d.job_title}</option>)}
      </select>
      <input type="file" accept="application/pdf" onChange={e => { const input = e.target as HTMLInputElement; setFileName(input.files?.[0]?.name ?? ""); } } style={{ marginRight: 8 }} />
      <button onClick={upload} disabled={!driveId || !fileName}>Upload &amp; Extract</button>
      <p style={{ marginTop: 12, color: "#666" }}>OCR + AI extraction runs server-side; results stored in tpo_circular_extractions for human review before publishing.</p>
    </div>
  );
}
