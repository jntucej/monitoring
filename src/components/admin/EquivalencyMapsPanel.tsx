"use client";
import { useState } from "react";
import { ArrowRightLeft, Plus, AlertTriangle } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";

interface EquivMap {
  fromReg: string;
  fromCode: string;
  toReg: string;
  toCode: string;
  creditDelta: number;
  bridgeRequired: boolean;
  note: string;
}

// Admin: manage cross-regulation subject equivalency maps (detained /
// readmitted cohort transfers). Prerequisites + credits map automatically.
// Wires to GET/POST /api/admin/equivalency-maps.
export default function EquivalencyMapsPanel() {
  const { catalog } = useCatalog();
  const regs = catalog?.regulations ?? [];
  const [maps, setMaps] = useState<EquivMap[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState({
    fromReg: regs[0]?.code ?? "JJR23",
    fromCode: "",
    toReg: regs[0]?.code ?? "JJR27",
    toCode: "",
    creditDelta: 0,
    bridgeRequired: false,
    note: "",
  });
  const [msg, setMsg] = useState<string | null>(null);

  async function loadMaps() {
    try {
      const r = await fetch("/api/admin/equivalency-maps");
      if (r.ok) {
        const j = await r.json();
        setMaps(j.maps ?? []);
      }
    } catch {
      /* offline / mock */
    }
    setLoaded(true);
  }

  async function addMap(e: React.FormEvent) {
    e.preventDefault();
    if (!form.fromCode.trim() || !form.toCode.trim()) {
      setMsg("From code and to code are required.");
      return;
    }
    const r = await fetch("/api/admin/equivalency-maps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        fromCode: form.fromCode.trim(),
        toCode: form.toCode.trim(),
      }),
    });
    if (r.status === 201) {
      setMsg("Equivalency map created.");
      setForm((f) => ({ ...f, fromCode: "", toCode: "", note: "" }));
      await loadMaps();
    } else {
      setMsg(`Failed: HTTP ${r.status}`);
    }
  }

  const selCls = "border border-slate-300 rounded-lg px-2 py-1.5 text-xs";

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3">
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <h2 className="font-bold text-sm flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-amber-600" />
          <span>Cross-Regulation Subject Equivalency Maps</span>
        </h2>
        <span className="text-[11px] text-slate-500">Detained / readmitted transfers</span>
      </div>

      <form onSubmit={addMap} className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
        <select className={selCls} value={form.fromReg} onChange={(e) => setForm({ ...form, fromReg: e.target.value })}>
          {regs.map((r) => <option key={r.code} value={r.code}>From {r.code}</option>)}
        </select>
        <input className={selCls} placeholder="From Code (CS501PC)" value={form.fromCode} onChange={(e) => setForm({ ...form, fromCode: e.target.value })} />
        <select className={selCls} value={form.toReg} onChange={(e) => setForm({ ...form, toReg: e.target.value })}>
          {regs.map((r) => <option key={r.code} value={r.code}>To {r.code}</option>)}
        </select>
        <input className={selCls} placeholder="To Code (CS301PC)" value={form.toCode} onChange={(e) => setForm({ ...form, toCode: e.target.value })} />
        <input className={selCls} placeholder="Note / bridge" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        <button type="submit" className="py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer flex items-center justify-center gap-1">
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </form>

      {msg && (
        <div className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${msg.startsWith("Failed") ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>
          {msg.startsWith("Failed") ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0" />}
          <span>{msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
        {loaded && maps.length === 0 && (
          <div className="text-slate-500 py-2">No equivalency maps yet. Add the first mapping above.</div>
        )}
        {maps.map((eq, i) => (
          <div key={`${eq.fromReg}-${eq.fromCode}-${eq.toReg}-${eq.toCode}-${i}`} className="border border-slate-200 rounded-xl p-2.5 bg-slate-50 flex items-center justify-between gap-2">
            <div>
              <div className="font-mono font-bold text-slate-900">
                {eq.fromReg}:{eq.fromCode} → {eq.toReg}:{eq.toCode}
              </div>
              <div className="text-[11px] text-slate-600">{eq.note || "Mapped for readmitted cohort transfer"}</div>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${eq.bridgeRequired ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
              {eq.bridgeRequired ? "Bridge Required" : "Direct 1:1"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
