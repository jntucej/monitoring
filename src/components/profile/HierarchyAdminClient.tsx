// src/components/profile/HierarchyAdminClient.tsx
"use client";

import { useState, useEffect } from "react";
import { useAuthStore } from "@/stores/authStore";
import {
  Plus, Trash2, Users, Layers, ShieldAlert, Save,
} from "lucide-react";

const REL_TYPES = [
  "reports_to", "supervises", "delegates_to", "escalates_to",
  "coordinates_with", "collaborates_with", "acts_on_behalf_of", "associated_with",
] as const;

interface Rel {
  id: string;
  relationship: string;
  source_name: string | null;
  source_position: string | null;
  target_name: string | null;
  target_position: string | null;
  status: string;
  source_id: string;
  target_id: string;
}

function relLabel(r: string) {
  return r.replace(/_/g, " ");
}

export function HierarchyAdminClient() {
  const { role } = useAuthStore();
  const canManage = role === "admin" || role === "sysadmin";

  const [rels, setRels] = useState<Rel[]>([]);
  const [loading, setLoading] = useState(true);

  // New-relationship form state
  const [sourceName, setSourceName] = useState("");
  const [targetName, setTargetName] = useState("");
  const [type, setType] = useState<string>(REL_TYPES[0]);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    fetch("/api/hierarchy", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setRels(j?.data?.relationships ?? []))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const create = async () => {
    setSaveMsg(null);
    setErrMsg(null);
    // The create API takes entity IDs. In this dev surface the admin enters
    // display names; we look the ID up from the directory. For the common
    // case where the name IS a mock user id prefix we try both.
    const dirRes = await fetch("/api/directory", { cache: "no-store" });
    const dir = dirRes.ok ? await dirRes.json() : { data: { directory: [] } };
    const dirList: any[] = dir?.data?.directory ?? [];
    const findId = (name: string) =>
      dirList.find((d) => d.name.toLowerCase() === name.trim().toLowerCase())?.userId ??
      dirList.find((d) => d.name.toLowerCase().includes(name.trim().toLowerCase()))?.userId ??
      null;

    const sourceId = findId(sourceName);
    const targetId = findId(targetName);
    if (!sourceId || !targetId) {
      setErrMsg("Both source and target must match a person in the directory.");
      return;
    }

    const res = await fetch("/api/hierarchy/relationships", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sourceType: "user", sourceId,
        targetType: "user", targetId,
        relationship: type,
      }),
    });
    if (res.status === 201) {
      setSaveMsg(`Added "${type}" relationship.`);
      setSourceName("");
      setTargetName("");
      load();
    } else {
      const j = await res.json().catch(() => ({}));
      setErrMsg(j?.error?.message ?? `Failed (${res.status}).`);
    }
  };

  const revoke = async (rel: Rel) => {
    const res = await fetch(`/api/hierarchy/relationships/${rel.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "revoked" }),
    });
    if (res.ok) load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Hierarchy Administration</h1>
        <p className="mt-1 text-xs text-text-muted">
          Manage reporting, supervision, delegation and escalation relationships and position assignments.
        </p>
        {!canManage && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600">
            <ShieldAlert className="h-4 w-4" />
            Read-only: your role ({role}) cannot modify the hierarchy. Admin/sysadmin required.
          </div>
        )}
      </div>

      {/* Create form */}
      {canManage && (
        <div className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-text-primary">
            <Plus className="h-4 w-4" />
            Add relationship
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="Source person (name)"
              className="rounded-lg border border-border bg-bg-sunken px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:border-action-primary/50 focus:outline-none"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="rounded-lg border border-border bg-bg-sunken px-3 py-2 text-xs text-text-primary focus:outline-none"
            >
              {REL_TYPES.map((t) => (
                <option key={t} value={t}>{relLabel(t)}</option>
              ))}
            </select>
            <input
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
              placeholder="Target person (name)"
              className="rounded-lg border border-border bg-bg-sunken px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
            />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <button
              type="button"
              onClick={create}
              className="inline-flex items-center gap-1.5 rounded-full bg-action-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <Save className="h-3.5 w-3.5" />
              Add relationship
            </button>
            {saveMsg && <span className="text-xs text-emerald-500">{saveMsg}</span>}
            {errMsg && <span className="text-xs text-amber-500">{errMsg}</span>}
          </div>
        </div>
      )}

      {/* Relationship list */}
      <div className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
          <Layers className="h-4 w-4" />
          {rels.length} relationships
        </h2>
        {loading ? (
          <p className="text-sm text-text-muted">Loading…</p>
        ) : rels.length === 0 ? (
          <p className="text-sm text-text-muted">No relationships yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {rels.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-lg bg-bg-sunken px-3 py-2 text-xs">
                <Users className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                <span className="font-medium text-text-primary">{r.source_name ?? r.source_position ?? "—"}</span>
                <span className="rounded bg-action-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-action-primary">
                  {relLabel(r.relationship)}
                </span>
                <span className="font-medium text-text-primary">{r.target_name ?? r.target_position ?? "—"}</span>
                {r.status !== "active" && (
                  <span className="text-[10px] uppercase text-amber-500">{r.status}</span>
                )}
                {canManage && r.status === "active" && (
                  <button
                    type="button"
                    onClick={() => revoke(r)}
                    className="ml-auto inline-flex items-center gap-1 text-text-muted hover:text-amber-500"
                    title="Revoke relationship"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
