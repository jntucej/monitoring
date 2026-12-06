"use client";

import { useEffect, useState } from "react";
import { MessageSquare, Send } from "lucide-react";

interface Feedback { id: string; subject: string; message: string; department_id: string | null; ticket_number: string | null; supervisor_name: string | null; created_at: string; }

export function DepartmentFeedbackPanel() {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [ticket, setTicket] = useState("");
  const [department, setDepartment] = useState("");
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [status, setStatus] = useState<string | null>(null);

  async function load() {
    const r = await fetch("/api/supervisor/feedback");
    const j = await r.json();
    setFeedback(j?.data?.feedback ?? []);
  }

  useEffect(() => { load(); }, []);

  async function submit() {
    if (!subject || !message) { setStatus("Subject and message required"); return; }
    const r = await fetch("/api/supervisor/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, message, ticket_number: ticket || null, department_id: department || null }),
    });
    if (r.ok) {
      setStatus("Feedback sent to department");
      setSubject(""); setMessage(""); setTicket(""); setDepartment("");
      load();
    } else {
      setStatus("Failed to send feedback");
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-bg-surface p-4 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2"><MessageSquare className="h-4 w-4" /> Send feedback to department</h3>
        <input placeholder="Subject" value={subject} onChange={e => setSubject(e.target.value)} className="w-full rounded-md border px-2 py-1 text-sm" />
        <input placeholder="Department ID (optional)" value={department} onChange={e => setDepartment(e.target.value)} className="w-full rounded-md border px-2 py-1 text-sm" />
        <input placeholder="Ticket # (optional)" value={ticket} onChange={e => setTicket(e.target.value)} className="w-full rounded-md border px-2 py-1 text-sm" />
        <textarea placeholder="Message" value={message} onChange={e => setMessage(e.target.value)} className="w-full rounded-md border px-2 py-1 text-sm" rows={3} />
        <button onClick={submit} className="flex items-center gap-1 rounded-md bg-action-primary px-3 py-1.5 text-sm text-white">
          <Send className="h-4 w-4" /> Send
        </button>
        {status && <p className="text-xs text-text-muted">{status}</p>}
      </div>

      <div className="rounded-2xl border border-border bg-bg-surface p-4">
        <h3 className="text-sm font-semibold mb-2">Feedback history</h3>
        <ul className="space-y-1 text-xs">
          {feedback.map(f => (
            <li key={f.id} className="flex flex-col gap-0.5 border-b border-border pb-1">
              <span className="font-semibold">{f.subject} {f.ticket_number ? `(#${f.ticket_number})` : ""}</span>
              <span className="text-text-muted">{f.message}</span>
              <span className="text-[10px] text-text-muted">{f.supervisor_name ?? "Supervisor"} · {new Date(f.created_at).toLocaleString()}</span>
            </li>
          ))}
          {feedback.length === 0 && <li className="text-text-muted">No feedback sent yet</li>}
        </ul>
      </div>
    </div>
  );
}
