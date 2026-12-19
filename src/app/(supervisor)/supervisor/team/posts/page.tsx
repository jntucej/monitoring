"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useRef, useState } from "react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { RefreshCw, ScanLine, MapPin, Trash2, Download } from "lucide-react";

interface Post { id: string; code: string; name: string; location: string | null; hostel_id: string | null; gender_scope: string | null; location_id: string | null; location_name: string | null; is_temporary: boolean; assigned_guard_id: string | null; assigned_guard_name: string | null; }
interface Gate { id: string; name: string; }
interface Guard { id: string; name: string; }

export default function GuardPostsPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [guards, setGuards] = useState<Guard[]>([]);
  const [gates, setGates] = useState<Gate[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [showAudit, setShowAudit] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [postsR, auditR] = await Promise.all([
      fetch("/api/supervisor/guard-posts"),
      fetch("/api/supervisor/guard-posts/audit"),
    ]);
    const pj = await postsR.json();
    const aj = await auditR.json();
    setPosts(pj?.data?.posts ?? []);
    setGuards(pj?.data?.guards ?? []);
    setGates(pj?.data?.gates ?? []);
    setAudit(aj?.data?.audit ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function assign(postId: string, guardId: string | null, gateId?: string | null) {
    await fetch("/api/supervisor/guard-posts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: postId, assigned_guard_id: guardId, location_id: gateId }),
    });
    load();
  }

  const [adding, setAdding] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newHostel, setNewHostel] = useState("");
  const [newGender, setNewGender] = useState("all");
  const [newGate, setNewGate] = useState("");

  async function addPost() {
    if (!newCode || !newName) return;
    const r = await fetch("/api/supervisor/guard-posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: newCode, name: newName, location: null, hostel_id: newHostel || null, gender_scope: newGender, location_id: newGate || null, is_temporary: true }),
    });
    if (r.ok) {
      setAdding(false); setNewCode(""); setNewName(""); setNewHostel(""); setNewGender("all"); setNewGate("");
      load();
    }
  }

  async function deletePost(id: string) {
    if (!confirm("Delete this temporary post?")) return;
    await fetch(`/api/supervisor/guard-posts?id=${id}`, { method: "DELETE" });
    load();
  }

  function exportCSV() {
    const rows = ["Code,Location/Hostel,Scope,Assigned Guard,Temporary,Created"];
    posts.forEach(p => rows.push(`${p.code},"${p.name} ${p.hostel_id ?? ""}",${p.gender_scope ?? ""},${p.assigned_guard_name ?? "unassigned"},${p.is_temporary},`));
    const blob = new Blob([rows.join("\\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "guard-posts.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  async function startScan() {
    setScanning(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play(); }
      // scan loop
      const { default: jsQR } = await import("jsqr");
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      const tick = async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) { requestAnimationFrame(tick); return; }
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        ctx.drawImage(videoRef.current, 0, 0);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height);
        if (code?.data) {
          // find guard whose id matches scanned value
          const g = guards.find(x => x.id === code.data);
          if (g && posts.length) {
            // assign to first unassigned post
            const target = posts.find(p => !p.assigned_guard_id) ?? posts[0];
            await assign(target.id, g.id);
          }
          stopScan();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch {
      setScanning(false);
    }
  }

  function stopScan() {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setScanning(false);
  }

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Team", href: "/supervisor/team/posts" }, { label: "Guard posts" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Schedule security guards to posts/locations via simple table + QR scan"
        contextLabel="Guard Post Schedule"
        statusSummary="Assign guards to locations by dropdown or QR scan. Refresh anytime."
        why="One-click assignment keeps posts covered and visible at a glance."
        primaryAction={{ label: "Workers Roster", href: "/supervisor/team/workers" }}
        secondaryAction={{ label: "Live Guards", href: "/supervisor/team/shifts" }}
      />
      <div className="flex gap-2 flex-wrap">
        <button onClick={load} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
        <button onClick={startScan} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm">
          <ScanLine className="h-4 w-4" /> Scan QR to assign
        </button>
        <button onClick={() => setAdding(!adding)} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm">
          + Add post
        </button>
        <button onClick={exportCSV} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm">
          <Download className="h-4 w-4" /> Export CSV
        </button>
        <button onClick={() => setShowAudit(!showAudit)} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm">
          {showAudit ? "Hide" : "Show"} audit trail
        </button>
      </div>

      {adding && (
        <div className="flex flex-wrap gap-2 items-end rounded-lg border p-3">
          <input placeholder="Code" value={newCode} onChange={e => setNewCode(e.target.value)} className="rounded-md border px-2 py-1 text-sm" />
          <input placeholder="Name" value={newName} onChange={e => setNewName(e.target.value)} className="rounded-md border px-2 py-1 text-sm" />
          <input placeholder="Hostel (optional)" value={newHostel} onChange={e => setNewHostel(e.target.value)} className="rounded-md border px-2 py-1 text-sm" />
          <select value={newGate} onChange={e => setNewGate(e.target.value)} className="rounded-md border px-2 py-1 text-sm">
            <option value="">— no gate —</option>
            {gates.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <select value={newGender} onChange={e => setNewGender(e.target.value)} className="rounded-md border px-2 py-1 text-sm">
            <option value="all">All</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="mixed">Mixed</option>
          </select>
          <button onClick={addPost} className="rounded-md bg-action-primary px-3 py-1.5 text-sm text-white">Save</button>
        </div>
      )}

      {scanning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
          <video ref={videoRef} className="max-h-[70vh] rounded-lg" playsInline muted />
          <button onClick={stopScan} className="absolute top-4 right-4 rounded-md bg-white px-3 py-1.5 text-sm text-black">Stop</button>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <table className="min-w-full text-sm">
          <thead className="bg-bg-elevated">
            <tr>
              <th className="px-3 py-2 text-left">Code</th>
              <th className="px-3 py-2 text-left">Location / Hostel</th>
              <th className="px-3 py-2 text-left">Scope</th>
              <th className="px-3 py-2 text-left">Gate</th>
              <th className="px-3 py-2 text-left">Assigned Guard</th>
              <th className="px-3 py-2 text-left">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && posts.length === 0 && (
              <tr><td colSpan={4} className="px-3 py-4 text-center text-text-muted">Loading…</td></tr>
            )}
            {posts.map(p => (
              <tr key={p.id} className="border-t">
                <td className="px-3 py-2 font-mono">{p.code}</td>
                <td className="px-3 py-2">{p.name} {p.hostel_id ? `— ${p.hostel_id}` : ""} {p.location ? `— ${p.location}` : ""}</td>
                <td className="px-3 py-2 text-xs uppercase text-text-muted">{p.gender_scope}</td>
                <td className="px-3 py-2">
                  <select
                    value={p.location_id ?? ""}
                    onChange={e => assign(p.id, p.assigned_guard_id, e.target.value || null)}
                    className="rounded-md border px-2 py-1"
                  >
                    <option value="">— no gate —</option>
                    {gates.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <select
                    value={p.assigned_guard_id ?? ""}
                    onChange={e => assign(p.id, e.target.value || null, p.location_id)}
                    className="rounded-md border px-2 py-1"
                  >
                    <option value="">— unassigned —</option>
                    {guards.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </td>
                <td className="px-3 py-2 flex gap-2 items-center">
                  <MapPin className="h-4 w-4 text-text-muted" />
                  {p.is_temporary && (
                    <button onClick={() => deletePost(p.id)} className="text-action-danger" title="Delete temporary post">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {posts.length === 0 && !loading && (
              <tr><td colSpan={6} className="px-3 py-4 text-center text-text-muted">No posts. Add rows to guard_posts table.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showAudit && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="min-w-full text-sm">
            <thead className="bg-bg-elevated">
              <tr>
                <th className="px-3 py-2 text-left">When</th>
                <th className="px-3 py-2 text-left">Actor</th>
                <th className="px-3 py-2 text-left">Post</th>
                <th className="px-3 py-2 text-left">Action</th>
              </tr>
            </thead>
            <tbody>
              {audit.map((a: any) => (
                <tr key={a.id} className="border-t">
                  <td className="px-3 py-2 text-xs text-text-muted">{new Date(a.created_at).toLocaleString()}</td>
                  <td className="px-3 py-2">{a.actor_name ?? "—"}</td>
                  <td className="px-3 py-2 font-mono">{a.post_code ?? "—"}</td>
                  <td className="px-3 py-2">{a.action}</td>
                </tr>
              ))}
              {audit.length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-text-muted">No audit entries</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <DrillDownNav links={ [
  { href: "/supervisor/team/workers", label: "Workers" },
  { href: "/supervisor/team/shifts", label: "Assignments" },
  { href: "/supervisor/security", label: "Security ops" },
] } />
</div>
  );
}
