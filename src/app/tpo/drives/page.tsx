"use client";
import { useEffect, useState } from "react";

export default function TpoDrivesPage() {
  const [drives, setDrives] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const empty = { company_id: "", job_title: "", employment_type: "FULL_TIME", application_deadline: "", min_cgpa: "", eligible_batches: "", eligible_departments: "", eligible_branches: "" };
  const [form, setForm] = useState<any>(empty);

  useEffect(() => { load(); }, []);
  async function load() {
    const [d, c] = await Promise.all([fetch("/api/tpo/drives").then(r => r.json()), fetch("/api/tpo/companies").then(r => r.json())]);
    setDrives(d?.data?.drives ?? []);
    setCompanies(c?.data?.companies ?? []);
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      company_id: form.company_id,
      job_title: form.job_title,
      employment_type: form.employment_type,
      application_deadline: form.application_deadline ? new Date(form.application_deadline).toISOString() : undefined,
      min_cgpa: form.min_cgpa ? parseFloat(form.min_cgpa) : undefined,
      eligible_batches: form.eligible_batches ? form.eligible_batches.split(",").map((s: string) => parseInt(s, 10)).filter(Boolean) : [],
      eligible_departments: form.eligible_departments ? form.eligible_departments.split(",").map((s: string) => s.trim()) : [],
      eligible_branches: form.eligible_branches ? form.eligible_branches.split(",").map((s: string) => s.trim()) : [],
    };
    const r = await fetch("/api/tpo/drives", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    setMsg(r.ok ? "Drive created" : j?.message ?? "Failed");
    if (r.ok) load();
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Placement Drives</h1>
      {msg && <p>{msg}</p>}
      <form onSubmit={create} style={{ marginBottom: 24, display: "grid", gap: 6, maxWidth: 500 }}>
        <select value={form.company_id} onChange={e => setForm({ ...form, company_id: e.target.value })} required>
          <option value="">Select company</option>
          {companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input placeholder="Job title" value={form.job_title} onChange={e => setForm({ ...form, job_title: e.target.value })} required />
        <select value={form.employment_type} onChange={e => setForm({ ...form, employment_type: e.target.value })}>
          <option value="FULL_TIME">Full-time</option><option value="INTERNSHIP">Internship</option><option value="PART_TIME">Part-time</option><option value="CONTRACT">Contract</option>
        </select>
        <input type="date" value={form.application_deadline} onChange={e => setForm({ ...form, application_deadline: e.target.value })} />
        <input placeholder="Min CGPA" value={form.min_cgpa} onChange={e => setForm({ ...form, min_cgpa: e.target.value })} />
        <input placeholder="Graduation batches (comma)" value={form.eligible_batches} onChange={e => setForm({ ...form, eligible_batches: e.target.value })} />
        <input placeholder="Departments (comma)" value={form.eligible_departments} onChange={e => setForm({ ...form, eligible_departments: e.target.value })} />
        <input placeholder="Branches (comma)" value={form.eligible_branches} onChange={e => setForm({ ...form, eligible_branches: e.target.value })} />
        <button type="submit">Create draft drive</button>
      </form>
      <ul>{drives.map((d: any) => <li key={d.id}>{d.company_name} — {d.job_title} [{d.status}] batches={d.eligible_batches?.join(",")} branches={d.eligible_branches?.join(",")}</li>)}</ul>
    </div>
  );
}
