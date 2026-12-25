"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

export default function TpoNotificationDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [recipients, setRecipients] = useState<any[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    if (!id) return;
    const r = await fetch(`/api/tpo/notifications/recipients?campaign_id=${id}`);
    const j = await r.json();
    setRecipients(j?.data?.recipients ?? []);
  }

  useEffect(() => { load(); }, [id, filter]);

  const visible = filter === "ALL" ? recipients : recipients.filter((r: any) => r.status === filter);
  const sent = recipients.filter((r: any) => ["SENT", "DELIVERED"].includes(r.status)).length;
  const failed = recipients.filter((r: any) => r.status === "FAILED").length;

  return (
    <div style={{ padding: 24 }}>
      <h1>Notification Recipients — Campaign {id}</h1>
      {msg && <p>{msg}</p>}
      <p>Sent: {sent} · Failed: {failed} · Total: {recipients.length}</p>
      <select value={filter} onChange={e => setFilter(e.target.value)} style={{ marginBottom: 12 }}>
        <option value="ALL">All</option>
        <option value="QUEUED">Queued</option>
        <option value="SENT">Sent</option>
        <option value="DELIVERED">Delivered</option>
        <option value="FAILED">Failed</option>
      </select>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr><th>Student</th><th>Channel</th><th>Status</th><th>Attempts</th><th>Last error</th><th>Sent at</th></tr></thead>
        <tbody>
          {visible.map((r: any) => (
            <tr key={r.id}>
              <td>{r.student_id}</td>
              <td>{r.channel}</td>
              <td>{r.status}</td>
              <td>{r.attempts}</td>
              <td>{r.last_error ?? ""}</td>
              <td>{r.sent_at}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
