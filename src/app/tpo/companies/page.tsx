"use client";
import { useEffect, useState } from "react";

export default function TpoCompaniesPage() {
  const [companies, setCompanies] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", industry: "", location: "", website: "", hr_email: "" });
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { load(); }, []);
  async function load() {
    const r = await fetch("/api/tpo/companies");
    const j = await r.json();
    setCompanies(j?.data?.companies ?? []);
  }
  async function create(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/tpo/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const j = await r.json();
    setMsg(r.ok ? "Company created" : j?.message ?? "Failed");
    if (r.ok) { setForm({ name: "", industry: "", location: "", website: "", hr_email: "" }); load(); }
  }

  return (
    <div style={{ padding: 24 }}>
      <h1>Companies</h1>
      {msg && <p>{msg}</p>}
      <form onSubmit={create} style={{ marginBottom: 24, display: "grid", gap: 6, maxWidth: 400 }}>
        <input placeholder="Name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
        <input placeholder="Industry" value={form.industry} onChange={e => setForm({ ...form, industry: e.target.value })} />
        <input placeholder="Location" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} />
        <input placeholder="Website" value={form.website} onChange={e => setForm({ ...form, website: e.target.value })} />
        <input placeholder="HR email" value={form.hr_email} onChange={e => setForm({ ...form, hr_email: e.target.value })} />
        <button type="submit">Register company</button>
      </form>
      <ul>{companies.map((c: any) => <li key={c.id}>{c.name} — {c.industry} — {c.location}</li>)}</ul>
    </div>
  );
}
