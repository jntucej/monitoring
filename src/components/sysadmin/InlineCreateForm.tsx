"use client";

// InlineCreateForm — small, reusable "Add a new <thing>" form that posts to a
// given endpoint and calls onCreated on success. Keeps each view's create
// action self-contained without duplicating modal plumbing.

import { useState } from "react";
import { Plus, Loader2 } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";

export interface InlineCreateField {
  name: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  type?: "text" | "email" | "number" | "textarea" | "select";
  options?: Array<{ value: string; label: string }>;
}

export interface InlineCreateFormProps {
  /** Endpoint to POST to (e.g. /api/admin/webhooks). */
  endpoint: string;
  /** Title shown in the button + modal header. */
  title: string;
  /** Fields to render. */
  fields: InlineCreateField[];
  /** Extra fields merged into the payload (e.g. fixed role defaults). */
  extra?: Record<string, unknown>;
  /** Called on success (pass the returned JSON). */
  onCreated?: (json: unknown) => void;
  /** Optional confirmation message. */
  confirmLabel?: string;
}

export function InlineCreateForm({
  endpoint,
  title,
  fields,
  extra,
  onCreated,
  confirmLabel,
}: InlineCreateFormProps) {
  const addToast = useUIStore((s) => s.addToast);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.type === "select" ? f.options?.[0]?.value ?? "" : ""])),
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ ...form, ...extra }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        throw new Error(json?.error?.message ?? json?.message ?? `HTTP ${res.status}`);
      }
      addToast({ message: `${title} created`, variant: "success" });
      setOpen(false);
      onCreated?.(json);
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Create failed", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{ backgroundColor: "var(--accent)" }}
        className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-semibold text-white hover:opacity-95 active:scale-[0.98] transition-transform"
      >
        <Plus className="size-3.5" /> {title}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={submit}
            className="w-full max-w-md p-5 rounded-2xl border border-white/15 bg-[#141418] space-y-3"
          >
            <h3 className="text-sm font-bold font-mono">{title}</h3>
            {fields.map((f) => (
              <div key={f.name}>
                <label className="block text-xs font-medium mb-1 text-zinc-400">
                  {f.label}{f.required ? " *" : ""}
                </label>
                {f.type === "select" ? (
                  <select
                    value={form[f.name] ?? ""}
                    onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                    className="w-full px-3 min-h-[42px] rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white"
                  >
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea
                    required={f.required}
                    value={form[f.name] ?? ""}
                    onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                    placeholder={f.placeholder}
                    rows={3}
                    className="w-full px-3 py-2 rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white"
                  />
                ) : (
                  <input
                    required={f.required}
                    type={f.type === "number" ? "number" : f.type === "email" ? "email" : "text"}
                    value={form[f.name] ?? ""}
                    onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                    placeholder={f.placeholder}
                    className="w-full px-3 min-h-[42px] rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white"
                  />
                )}
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                style={{ backgroundColor: "var(--accent)" }}
                className="px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white disabled:opacity-50"
              >
                {busy ? <Loader2 className="size-3.5 animate-spin inline" /> : confirmLabel ?? "Create"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}