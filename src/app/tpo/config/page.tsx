"use client";
import { useEffect, useState } from "react";

export default function TpoConfigPage() {
  const [events, setEvents] = useState<any[]>([]);

  useEffect(() => {
    fetch("/api/tpo/audit/events")
      .then(r => r.json())
      .then(j => setEvents(j?.data?.events ?? []))
      .catch(() => setEvents([]));
  }, []);

  return (
    <div style={{ padding: 24 }}>
      <h1>Configuration &amp; Audit History</h1>
      <p>Every sensitive action (create/update/approve/upload) is recorded in tpo_audit_events.</p>
      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 16 }}>
        <thead><tr><th>Action</th><th>Resource</th><th>Actor</th><th>Created</th><th>Details</th></tr></thead>
        <tbody>
          {events.map((e: any) => (
            <tr key={e.id}>
              <td>{e.action}</td>
              <td>{e.resource_type}</td>
              <td>{e.actor_id}</td>
              <td>{e.created_at}</td>
              <td>{e.previous_value ? JSON.stringify(e.previous_value) : ""} → {e.new_value ? JSON.stringify(e.new_value) : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
