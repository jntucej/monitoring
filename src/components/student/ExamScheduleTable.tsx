"use client";

/**
 * ExamScheduleTable — the "exam scheduling with resource upload" surface.
 *
 * Read: /api/admin/exam-schedule (GET) → the exam_schedule table populated by
 * the CSV import. Rendered as a compact schedule table (date-grouped) with a
 * subject/hall/audience breakdown.
 *
 * Resource upload: attach a PDF/PPT to an existing slot so the student /
 * faculty viewer can pull the question paper or instruction set before the
 * exam. The file is stored on the slot's `audience` JSONB under
 * `resource` (id + name + size + content_type) so the slot stays single-row;
 * the blob itself is persisted via /api/uploads (the standard attachment
 * lane) and the returned URL is written back onto the slot.
 *
 * Role-gated: the upload control only renders for admin / hod / principal /
 * sysadmin / exam_superintendent (the roles that can write exam_schedule).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, FileUp, CalendarClock, Paperclip, Inbox } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";

interface SlotResource {
  name: string;
  size: number;
  content_type: string;
  storage_path: string;
  storage_kind: string;
  sha256: string;
}

interface ExamSlot {
  id: string;
  subject_code: string;
  exam_type: string;
  exam_date: string;
  start_time: string | null;
  end_time: string | null;
  hall: string | null;
  audience: unknown; // JSONB: array of audience tokens OR { resource: SlotResource, ... }
}

const UPLOAD_ROLES = new Set([
  "admin",
  "hod",
  "principal",
  "sysadmin",
  "exam_superintendent",
  "exam_branch",
  "oie",
]);

function resourceFromAudience(a: unknown): SlotResource | null {
  // The PATCH endpoint appends a {"__kind":"resource", …} element to the
  // audience JSONB array. Find that element (or an object-shaped audience).
  if (a && typeof a === "object") {
    if (Array.isArray(a)) {
      for (const el of a) {
        if (
          el &&
          typeof el === "object" &&
          (el as Record<string, unknown>).__kind === "resource"
        ) {
          const rr = el as Record<string, unknown>;
          return {
            name: String(rr.name ?? "resource"),
            size: Number(rr.size ?? 0),
            content_type: String(rr.content_type ?? "application/octet-stream"),
            storage_path: String(rr.storage_path ?? ""),
            storage_kind: String(rr.storage_kind ?? "volume"),
            sha256: String(rr.sha256 ?? ""),
          };
        }
      }
      return null;
    }
    // Object-shaped audience: the resource may live under .resource.
    const r = (a as Record<string, unknown>).resource;
    if (r && typeof r === "object") {
      const rr = r as Record<string, unknown>;
      if (typeof rr.name === "string" && typeof rr.storage_path === "string") {
        return {
          name: rr.name,
          size: Number(rr.size ?? 0),
          content_type: String(rr.content_type ?? "application/octet-stream"),
          storage_path: rr.storage_path,
          storage_kind: String(rr.storage_kind ?? "volume"),
          sha256: String(rr.sha256 ?? ""),
        };
      }
    }
  }
  return null;
}

export function ExamScheduleTable() {
  const role = useAuthStore((s) => s.user?.role) ?? null;
  const canUpload = role ? UPLOAD_ROLES.has(role) : false;

  const [slots, setSlots] = useState<ExamSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/exam-schedule", {
        headers: getAuthHeaders(),
        credentials: "include",
        cache: "no-store",
      });
      const body = await res.json();
      if (res.ok && body?.success) {
        setSlots((body.data?.items ?? []) as ExamSlot[]);
      } else {
        setError(body?.error?.message ?? "Failed to load the exam schedule.");
      }
    } catch {
      setError("Network error loading the exam schedule.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const fileRef = useRef<HTMLInputElement>(null);
  const targetSlotId = useRef<string | null>(null);

  async function uploadResource(slot: ExamSlot, file: File) {
    setUploading(slot.id);
    setMsg(null);
    targetSlotId.current = slot.id;
    try {
      // Single call: the PATCH endpoint stores the blob (attachment lane)
      // and writes the Saved record onto the slot's audience JSONB.
      const form = new FormData();
      form.append("file", file);
      form.append("slotId", slot.id);
      const patchRes = await fetch("/api/admin/exam-schedule", {
        method: "PATCH",
        headers: getAuthHeaders(),
        credentials: "include",
        body: form,
      });
      const patchBody = await patchRes.json().catch(() => null);
      if (!patchRes.ok)
        throw new Error(patchBody?.error?.message ?? "Upload failed");

      setMsg(`Attached ${file.name} to ${slot.subject_code}.`);
      void load();
    } catch (e) {
      setMsg(`Upload failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setUploading(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-text-muted">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading exam schedule…
      </div>
    );
  }

  if (error) {
    return (
      <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
        {error}
      </div>
    );
  }

  // Group by date → subject.
  const byDate = new Map<string, ExamSlot[]>();
  for (const s of slots) {
    const arr = byDate.get(s.exam_date) ?? [];
    arr.push(s);
    byDate.set(s.exam_date, arr);
  }
  const dates = [...byDate.keys()].sort();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-text-primary uppercase tracking-wide">
          <CalendarClock className="mr-1.5 inline h-3.5 w-3.5" /> Exam schedule
        </h2>
        <span className="text-xs text-text-muted">{slots.length} slots</span>
      </div>

      {msg && (
        <p className="rounded bg-bg-elevated p-2 text-xs text-text-secondary">
          {msg}
        </p>
      )}

      {dates.length === 0 ? (
        <div className="surface-card flex flex-col items-center gap-2 p-8 text-center">
          <Inbox className="h-6 w-6 text-text-muted" />
          <p className="text-sm text-text-secondary">
            No exam slots scheduled yet.
          </p>
          {canUpload && (
            <p className="text-xs text-text-muted">
              Import a schedule CSV via <code>/api/admin/exam-schedule</code> or
              attach resources to a slot once it exists.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {dates.map((d) => (
            <div key={d} className="surface-card p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-text-primary">
                  {new Date(d).toLocaleDateString(undefined, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
                <span className="text-[10px] text-text-muted">
                  {byDate.get(d)?.length} subject(s)
                </span>
              </div>
              <div className="space-y-1.5">
                {(byDate.get(d) ?? []).map((slot) => {
                  const resource = resourceFromAudience(slot.audience);
                  const audiences = Array.isArray(slot.audience)
                    ? (slot.audience as unknown[])
                        .filter(
                          (x) =>
                            !(
                              x &&
                              typeof x === "object" &&
                              (x as Record<string, unknown>).__kind ===
                                "resource"
                            ),
                        )
                        .join(" · ")
                    : null;
                  return (
                    <div
                      key={slot.id}
                      className="flex items-center justify-between gap-2 rounded bg-bg-base p-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-text-primary">
                          {slot.subject_code}
                        </p>
                        <p className="truncate text-[10px] text-text-muted">
                          {slot.exam_type}
                          {slot.start_time ? ` · ${slot.start_time}` : ""}
                          {slot.end_time ? `–${slot.end_time}` : ""}
                          {slot.hall ? ` · Hall ${slot.hall}` : ""}
                          {audiences ? ` · ${audiences}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {resource && (
                          <span
                            title={`${resource.name} · ${resource.size} bytes · ${resource.content_type}`}
                            className="inline-flex items-center gap-1 rounded bg-bg-elevated px-1.5 py-0.5 text-[10px] text-text-secondary"
                          >
                            <Paperclip className="h-3 w-3" />
                            {resource.name.length > 18
                              ? resource.name.slice(0, 18) + "…"
                              : resource.name}
                          </span>
                        )}
                        {canUpload && (
                          <button
                            type="button"
                            onClick={() => {
                              targetSlotId.current = slot.id;
                              fileRef.current?.click();
                            }}
                            disabled={uploading === slot.id}
                            className="inline-flex items-center gap-1 rounded bg-action-primary px-1.5 py-0.5 text-[10px] font-medium text-white disabled:opacity-40"
                          >
                            <FileUp className="h-3 w-3" />
                            {uploading === slot.id
                              ? "Uploading…"
                              : resource
                                ? "Replace"
                                : "Attach"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {canUpload && (
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            const slotId = targetSlotId.current;
            if (f && slotId) {
              const slot = slots.find((s) => s.id === slotId);
              if (slot) void uploadResource(slot, f);
            }
          }}
        />
      )}
    </div>
  );
}
