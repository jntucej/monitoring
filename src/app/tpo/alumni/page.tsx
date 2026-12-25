"use client";
import { useState } from "react";

export default function TpoAlumniPage() {
  const [studentId, setStudentId] = useState("");
  const [gradYear, setGradYear] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function transition() {
    const r = await fetch("/api/tpo/alumni/transition", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student_id: studentId, graduation_year: gradYear ? parseInt(gradYear, 10) : undefined }),
    });
    const j = await r.json();
    setMsg(r.ok ? "Student transitioned to alumni" : j?.message ?? "Failed");
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Alumni Lifecycle</h1>
      {msg && <p>{msg}</p>}
      <p>Graduation is a lifecycle transition, not deletion. Alumni records remain queryable for historical-batch drives.</p>
      <div style={{ display: "grid", gap: 6, maxWidth: 400, marginTop: 16 }}>
        <input placeholder="Student user_id (UUID)" value={studentId} onChange={e => setStudentId(e.target.value)} />
        <input placeholder="Graduation year" value={gradYear} onChange={e => setGradYear(e.target.value)} />
        <button onClick={transition} disabled={!studentId}>Transition to alumni</button>
      </div>
    </div>
  );
}
