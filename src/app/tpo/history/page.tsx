"use client";
import { useEffect, useState } from "react";

export default function TpoHistoryPage() {
  const [drives, setDrives] = useState<any[]>([]);

  useEffect(() => {
    fetch("/api/tpo/drives").then(r => r.json()).then(j => {
      setDrives((j?.data?.drives ?? []).filter((d: any) => ["CLOSED", "CANCELLED", "PUBLISHED"].includes(d.status)));
    });
  }, []);

  return (
    <div style={{ padding: 24 }}>
      <h1>Placement History</h1>
      <p>Historical drives preserved (no deletion). Alumni records remain queryable via lifecycle_status.</p>
      <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 16 }}>
        <thead><tr><th>Company</th><th>Job title</th><th>Status</th><th>Deadline</th><th>Created</th></tr></thead>
        <tbody>
          {drives.map((d: any) => (
            <tr key={d.id}>
              <td>{d.company_name}</td>
              <td>{d.job_title}</td>
              <td>{d.status}</td>
              <td>{d.application_deadline}</td>
              <td>{d.created_at}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
