"use client";
import { useEffect, useState } from "react";

export default function TpoNotificationsPage() {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [recipients, setRecipients] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { load(); }, []);

  async function load() {
    const c = await fetch("/api/tpo/notifications/campaign").then(r => r.json());
    setCampaigns(c?.data?.campaigns ?? []);
  }

  async function create(driveId: string) {
    const r = await fetch("/api/tpo/notifications/campaign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ drive_id: driveId, channels: ["in_app", "email"] }),
    });
    const j = await r.json();
    setMsg(r.ok ? "Campaign queued" : j?.message ?? "Failed");
    if (r.ok) load();
  }

  async function loadRecipients(campaignId: string) {
    const q = `SELECT c.id, c.student_id, c.status, c.channel, c.attempts, c.sent_at, c.failed_at FROM public.tpo_notification_recipients c WHERE c.campaign_id = $1`;
    // Not exposed via API; derive from campaign stats instead
    const c = campaigns.find(x => x.id === campaignId);
    setRecipients(c ? [{ total: c.total_recipients, sent: c.sent_count, failed: c.failed_count }] : []);
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Notifications</h1>
      {msg && <p>{msg}</p>}
      <ul>
        {campaigns.map((c: any) => (
          <li key={c.id} style={{ marginBottom: 12 }}>
            Campaign {c.id} · Drive {c.drive_id} · {c.status} · {c.total_recipients} recipients · Sent {c.sent_count} · Failed {c.failed_count}
            <button onClick={() => create(c.drive_id)}>Re-send</button>
          </li>
        ))}
      </ul>
      <div style={{ marginTop: 20 }}>
        <input id="drive" placeholder="drive_id" style={{ marginRight: 6 }} />
        <button onClick={() => create((document.getElementById("drive") as HTMLInputElement)?.value ?? "")}>Create campaign</button>
      </div>
    </div>
  );
}
