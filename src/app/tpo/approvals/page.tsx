"use client";
import { useEffect, useState } from "react";

export default function TpoApprovalsPage() {
  const [pending, setPending] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/tpo/drives").then(r => r.json()).then(j => {
      setPending((j?.data?.drives ?? []).filter((d: any) => d.status === "PENDING_REVIEW" || d.status === "DRAFT"));
    });
  }, []);

  async function act(driveId: string, decision: string) {
    const r = await fetch("/api/tpo/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drive_id: driveId, decision }),
    });
    const j = await r.json();
    setMsg(r.ok ? `Decision: ${decision}` : j?.message ?? "Failed");
    load();
  }

  async function load() {
    const r = await fetch("/api/tpo/drives");
    const j = await r.json();
    setPending((j?.data?.drives ?? []).filter((d: any) => ["PENDING_REVIEW", "DRAFT"].includes(d.status)));
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Approval Queue</h1>
      {msg && <p>{msg}</p>}
      <ul>
        {pending.map((d: any) => (
          <li key={d.id} style={{ marginBottom: 12 }}>
            {d.company_name} — {d.job_title} [{d.status}]<br />
            <button onClick={() => act(d.id, "APPROVE")}>Approve</button>
            <button onClick={() => act(d.id, "REJECT")}>Reject</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
