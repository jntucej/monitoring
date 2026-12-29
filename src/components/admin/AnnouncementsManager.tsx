"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useUIStore } from "@/stores/uiStore";
import { getAuthHeaders } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/admin/shared/ConfirmDialog";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { Megaphone, Plus, Trash2, Eye, EyeOff, Send, Calendar } from "lucide-react";
import type { BadgeVariant } from "@/components/ui/badge";

function statusBadgeVariant(isPub: boolean, hasSchedule: boolean): BadgeVariant {
  if (isPub) return "success";
  if (hasSchedule) return "dayout";
  return "offline";
}

function priorityBadgeVariant(p: string | null): BadgeVariant {
  if (p === "critical" || p === "high") return "exit";
  if (p === "medium") return "success";
  return "offline";
}

type Announcement = {
  id: string;
  title: string;
  message: string;
  priority: string | null;
  audience: string | null;
  scheduled_at: string | null;
  is_published: boolean;
  created_at: string;
};

const AUDIENCE_OPTIONS = [
  { value: "all", label: "All Users" },
  { value: "operator", label: "Operators" },
  { value: "faculty", label: "Faculty" },
  { value: "student", label: "Students" },
  { value: "staff", label: "Staff" },
  { value: "guardian", label: "Guardians / Parents" },
  { value: "principal", label: "Principal" },
  { value: "hod", label: "HODs" },
  { value: "dean", label: "Deans" },
];

const DEPARTMENT_OPTIONS = [
  "Computer Science", "Electronics", "Mechanical", "Civil", "Electrical",
  "Information Technology", "Chemical", "Biotechnology", "Mathematics",
  "Physics", "Chemistry", "English", "Management", "Commerce",
];

const CLASS_OPTIONS = [
  "CSE-1", "CSE-2", "CSE-3", "CSE-4", "ECE-1", "ECE-2", "ECE-3", "ECE-4",
  "MECH-1", "MECH-2", "MECH-3", "MECH-4", "CIVIL-1", "CIVIL-2", "CIVIL-3", "CIVIL-4",
  "IT-1", "IT-2", "IT-3", "IT-4", "EEE-1", "EEE-2", "EEE-3", "EEE-4",
];

const PRIORITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "critical", label: "Critical" },
];

export function AnnouncementsManager() {
  const { addToast } = useUIStore();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState("all");
  const [targetRoles, setTargetRoles] = useState<string[]>([]);
  const [targetDepartments, setTargetDepartments] = useState<string[]>([]);
  const [targetClasses, setTargetClasses] = useState<string[]>([]);
  const [targetUsers, setTargetUsers] = useState<string>("");
  const [requireAcknowledgement, setRequireAcknowledgement] = useState(false);
  const [links, setLinks] = useState<Array<{ url: string; label: string }>>([]);
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [attachments, setAttachments] = useState<Array<{ type: string; url: string; label?: string; mimeType?: string }>>([]);
  const [priority, setPriority] = useState("medium");
  const [publishNow, setPublishNow] = useState(true);
  const [publishAt, setPublishAt] = useState("");

  const [confirm, setConfirm] = useState<{
    open: boolean;
    title: string;
    body: string;
    action: () => Promise<void>;
  }>({ open: false, title: "", body: "", action: async () => {} });

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/announcements", { headers: getAuthHeaders() });
      const result = await res.json();
      const rows: Announcement[] = result.data?.rows ?? [];
      setAnnouncements(rows);
    } catch {
      addToast({ variant: "error", title: "Error", message: "Failed to load announcements." });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          audience,
          targetRoles: targetRoles.length > 0 ? targetRoles : (audience === "all" ? ["all"] : [audience]),
          targetDepartments,
          targetClasses,
          targetUsers: targetUsers
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          requireAcknowledgement,
          attachments: [
            ...links.map((l) => ({ type: "link", url: l.url, label: l.label || l.url })),
            ...attachments,
          ],
          priority,
          publishAt: publishNow ? undefined : publishAt || undefined,
          publishNow,
        }),
      });
      const result = await res.json();
      if (res.ok) {
        addToast({ variant: "success", title: "Created", message: publishNow ? "Broadcast published." : "Broadcast scheduled." });
        setTitle("");
        setMessage("");
        setPublishNow(true);
        setPublishAt("");
        setShowCreate(false);
        fetchAnnouncements();
      } else {
        addToast({ variant: "error", title: "Error", message: result?.message ?? result?.error?.message ?? "Failed to create announcement." });
      }
    } catch {
      addToast({ variant: "error", title: "Error", message: "Failed to create announcement." });
    }
  };

  const runPatch = async (id: string, patch: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/announcements/${id}`, {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify(patch),
    });
    const result = await res.json();
    if (!res.ok) {
      addToast({ variant: "error", title: "Error", message: result?.message ?? "Failed to update announcement." });
      return;
    }
    addToast({ variant: "success", title: "Updated", message: "Announcement saved." });
    fetchAnnouncements();
  };

  const handleTogglePublish = (a: Announcement) => {
    const newPub = !a.is_published;
    if (newPub) {
      setConfirm({
        open: true,
        title: "Publish announcement?",
        body: `"${a.title}" will be immediately visible to ${a.audience ?? "all"} users.`,
        action: () => runPatch(a.id, { publishNow: true, is_published: true }),
      });
    } else {
      runPatch(a.id, { is_published: false });
    }
  };

  const handleSchedule = (a: Announcement, when: string) => {
    if (!when) {
      addToast({ variant: "warning", title: "No time set", message: "Enter a future publish time first." });
      return;
    }
    setConfirm({
      open: true,
      title: "Schedule announcement?",
      body: `"${a.title}" will be scheduled to publish at ${new Date(when).toLocaleString()}.`,
      action: () => runPatch(a.id, { publishAt: when, is_published: false }),
    });
  };

  const handleDelete = (a: Announcement) => {
    setConfirm({
      open: true,
      title: "Delete announcement?",
      body: `"${a.title}" will be permanently removed. This cannot be undone.`,
      action: async () => {
        const res = await fetch(`/api/admin/announcements/${a.id}`, {
          method: "DELETE",
          headers: getAuthHeaders(),
        });
        if (res.ok) {
          addToast({ variant: "success", title: "Deleted", message: "Announcement removed." });
          fetchAnnouncements();
        } else {
          addToast({ variant: "error", title: "Error", message: "Failed to delete announcement." });
        }
      },
    });
  };

  const scheduleTime = (a: Announcement) => {
    const el = prompt("Schedule publish time (YYYY-MM-DDTHH:MM):", a.scheduled_at ?? "");
    if (el) handleSchedule(a, el);
  };

  if (loading) return <WidgetLoading />;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-2xl font-bold tracking-tight">Announcements</p>
          <p className="text-sm text-text-muted">Create, schedule, and publish broadcast notifications.</p>
        </div>
        <Button onClick={() => setShowCreate(!showCreate)} className="gap-2">
          <Plus className="w-4 h-4" /> {showCreate ? "Cancel" : "New Broadcast"}
        </Button>
      </div>

      {showCreate && (
        <Card className="surface-card p-4">
          <form onSubmit={handleCreate} className="space-y-4">
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-action-warning" /> Create Broadcast
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Title"
                maxLength={200}
                className="surface-card p-2 text-sm"
              />
              <select value={audience} onChange={(e) => setAudience(e.target.value)} className="surface-card p-2 text-sm">
                {AUDIENCE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="surface-card p-2 text-sm">
                {PRIORITY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>

            {/* Enterprise recipient targeting */}
            <div className="space-y-3 rounded-lg border border-border bg-bg-surface p-3">
              <p className="text-sm font-semibold text-text-primary">Recipient Targeting (Enterprise)</p>
              <p className="text-xs text-text-muted">
                Leave all empty to use the audience dropdown above. Selecting any option below overrides the audience.
              </p>

              {/* Roles */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Target Roles</label>
                <div className="flex flex-wrap gap-2">
                  {AUDIENCE_OPTIONS.filter((o) => o.value !== "all").map((o) => (
                    <label key={o.value} className="flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={targetRoles.includes(o.value)}
                        onChange={(e) => {
                          if (e.target.checked) setTargetRoles([...targetRoles, o.value]);
                          else setTargetRoles(targetRoles.filter((r) => r !== o.value));
                        }}
                        className="rounded border-border"
                      />
                      {o.label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Departments */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Target Departments</label>
                <select
                  multiple
                  value={targetDepartments}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions, (o) => o.value);
                    setTargetDepartments(selected);
                  }}
                  className="surface-card p-2 text-sm w-full"
                  size={4}
                >
                  {DEPARTMENT_OPTIONS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              {/* Classes */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">Target Classes / Sections</label>
                <select
                  multiple
                  value={targetClasses}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions, (o) => o.value);
                    setTargetClasses(selected);
                  }}
                  className="surface-card p-2 text-sm w-full"
                  size={4}
                >
                  {CLASS_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Individual users */}
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1">
                  Target Individual Users (comma-separated user IDs)
                </label>
                <input
                  value={targetUsers}
                  onChange={(e) => setTargetUsers(e.target.value)}
                  placeholder="uuid1, uuid2, ..."
                  className="surface-card p-2 text-sm w-full"
                />
              </div>

              {/* Require acknowledgement */}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={requireAcknowledgement}
                  onChange={(e) => setRequireAcknowledgement(e.target.checked)}
                  className="rounded border-border"
                />
                Require acknowledgement (recipients must confirm they read this)
              </label>
            </div>

            {/* Rich content: links & attachments */}
            <div className="space-y-3 rounded-lg border border-border bg-bg-surface p-3">
              <p className="text-sm font-semibold text-text-primary">Rich Content (Links & Files)</p>

              {/* Add link */}
              <div className="flex gap-2">
                <input
                  value={newLinkUrl}
                  onChange={(e) => setNewLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="surface-card p-2 text-sm flex-1"
                />
                <input
                  value={newLinkLabel}
                  onChange={(e) => setNewLinkLabel(e.target.value)}
                  placeholder="Label (optional)"
                  className="surface-card p-2 text-sm w-40"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newLinkUrl.trim()) {
                      setLinks([...links, { url: newLinkUrl.trim(), label: newLinkLabel.trim() }]);
                      setNewLinkUrl("");
                      setNewLinkLabel("");
                    }
                  }}
                  className="surface-card px-3 py-2 text-sm font-medium hover:bg-bg-elevated"
                >
                  Add Link
                </button>
              </div>

              {/* Links list */}
              {links.length > 0 && (
                <div className="space-y-1">
                  {links.map((l, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs">
                      <span className="text-action-primary truncate flex-1">{l.label || l.url}</span>
                      <button
                        type="button"
                        onClick={() => setLinks(links.filter((_, j) => j !== i))}
                        className="text-action-danger hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Drag-and-drop file upload */}
              <div
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDrop={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const files = Array.from(e.dataTransfer.files);
                  for (const file of files) {
                    const form = new FormData();
                    form.append("file", file);
                    try {
                      const res = await fetch("/api/admin/announcements/upload", {
                        method: "POST",
                        headers: getAuthHeaders(),
                        body: form,
                      });
                      const result = await res.json();
                      if (res.ok && result.data) {
                        setAttachments((prev) => [...prev, result.data]);
                        addToast({ variant: "success", title: "Uploaded", message: file.name });
                      } else {
                        addToast({ variant: "error", title: "Upload failed", message: result?.message ?? "Could not upload file." });
                      }
                    } catch {
                      addToast({ variant: "error", title: "Upload failed", message: file.name });
                    }
                  }
                }}
                onClick={() => {
                  const input = document.querySelector<HTMLInputElement>("#announcement-file-input");
                  input?.click();
                }}
                className="rounded-lg border-2 border-dashed border-border bg-bg-elevated p-6 text-center text-sm text-text-muted hover:border-action-primary transition-colors cursor-pointer"
              >
                <p className="font-medium">Drag & drop files here, or click to select</p>
                <p className="text-xs mt-1">PDF, DOC, XLS, images (JPG/PNG/GIF/WebP), videos (MP4/WebM), text — max 25 MB each</p>
                <input
                  id="announcement-file-input"
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.gif,.webp,.mp4,.webm,.txt"
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files ?? []);
                    for (const file of files) {
                      const form = new FormData();
                      form.append("file", file);
                      try {
                        const res = await fetch("/api/admin/announcements/upload", {
                          method: "POST",
                          headers: getAuthHeaders(),
                          body: form,
                        });
                        const result = await res.json();
                        if (res.ok && result.data) {
                          setAttachments((prev) => [...prev, result.data]);
                          addToast({ variant: "success", title: "Uploaded", message: file.name });
                        } else {
                          addToast({ variant: "error", title: "Upload failed", message: result?.message ?? "Could not upload file." });
                        }
                      } catch {
                        addToast({ variant: "error", title: "Upload failed", message: file.name });
                      }
                    }
                    e.target.value = "";
                  }}
                />
              </div>

              {/* Uploaded files list */}
              {attachments.length > 0 && (
                <div className="space-y-1">
                  {attachments.map((a, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs">
                      <span className="text-xs uppercase font-medium text-text-muted w-12">{a.type}</span>
                      <span className="text-action-primary truncate flex-1">{a.label}</span>
                      <button
                        type="button"
                        onClick={() => setAttachments(attachments.filter((_, j) => j !== i))}
                        className="text-action-danger hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Rich text editor toolbar */}
            <div className="flex flex-wrap gap-1 rounded-t-lg border border-border bg-bg-elevated p-1">
              {[
                { cmd: "bold", label: "B", style: "font-bold" },
                { cmd: "italic", label: "I", style: "italic" },
                { cmd: "underline", label: "U", style: "underline" },
                { cmd: "insertUnorderedList", label: "• List", style: "" },
                { cmd: "insertOrderedList", label: "1. List", style: "" },
                { cmd: "createLink", label: "Link", style: "" },
              ].map((btn) => (
                <button
                  key={btn.cmd}
                  type="button"
                  onClick={() => {
                    if (btn.cmd === "createLink") {
                      const url = prompt("Enter URL:");
                      if (url) document.execCommand(btn.cmd, false, url);
                    } else {
                      document.execCommand(btn.cmd, false);
                    }
                    const editor = document.getElementById("rich-editor");
                    if (editor) setMessage(editor.innerHTML);
                  }}
                  className={`surface-card px-2 py-1 text-xs hover:bg-bg-surface ${btn.style}`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
            <div
              id="rich-editor"
              contentEditable
              onInput={(e) => setMessage((e.target as HTMLElement).innerHTML)}
              className="surface-card w-full p-3 text-sm min-h-[120px] border border-border rounded-b-lg focus:outline-none focus:ring-1 focus:ring-action-primary"
              dangerouslySetInnerHTML={{ __html: message }}
            />
            <input type="hidden" name="message" value={message} />
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  checked={publishNow}
                  onChange={() => setPublishNow(true)}
                  className="accent-emerald-500"
                />
                <Send className="w-3.5 h-3.5" /> Publish now
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  checked={!publishNow}
                  onChange={() => setPublishNow(false)}
                  className="accent-amber-500"
                />
                <Calendar className="w-3.5 h-3.5" /> Schedule for later
              </label>
              {!publishNow && (
                <input
                  type="datetime-local"
                  value={publishAt}
                  onChange={(e) => setPublishAt(e.target.value)}
                  className="surface-card p-1.5 text-sm"
                />
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" size="sm" className="gap-1">
                {publishNow ? <Send className="w-3.5 h-3.5" /> : <Calendar className="w-3.5 h-3.5" />}
                {publishNow ? "Publish" : "Schedule"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="space-y-4">
        {announcements.length === 0 && (
          <Card className="surface-card p-6 text-center text-sm text-text-muted">No announcements yet.</Card>
        )}
        {announcements.map((a) => (
          <Card key={a.id} className="surface-card p-4">
            <div className="flex justify-between items-start gap-4">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-base">{a.title}</h3>
                  <Badge variant={statusBadgeVariant(a.is_published, !!a.scheduled_at)}>
                    {a.is_published ? "Published" : a.scheduled_at ? `Scheduled ${new Date(a.scheduled_at).toLocaleString()}` : "Draft"}
                  </Badge>
                  <Badge variant="entry" className="capitalize text-xs">{a.audience ?? "all"}</Badge>
                  {a.priority && (
                    <Badge variant={priorityBadgeVariant(a.priority)} className="text-xs">
                      {a.priority}
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-text-muted dark:text-text-secondary break-words">{a.message}</p>
                <p className="text-xs text-text-muted">
                  {a.is_published && !a.scheduled_at ? "Live now" : a.scheduled_at ? `Scheduled for ${new Date(a.scheduled_at).toLocaleString()}` : "Not yet published"}
                </p>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <Link
                  href={`/admin/announcements/${a.id}`}
                  className="action-btn min-h-8 px-2 text-[11px] font-medium text-text-secondary hover:bg-bg-elevated"
                >
                  View
                </Link>
                {!a.is_published && (
                  <Button variant="ghost" size="sm" title="Schedule" onClick={() => scheduleTime(a)}>
                    <Calendar className="w-4 h-4 text-action-warning" />
                  </Button>
                )}
                <Button variant="ghost" size="sm" title={a.is_published ? "Unpublish" : "Publish"} onClick={() => handleTogglePublish(a)}>
                  {a.is_published ? <EyeOff className="w-4 h-4 text-text-muted" /> : <Eye className="w-4 h-4 text-action-success" />}
                </Button>
                <Button variant="ghost" size="sm" title="Delete" onClick={() => handleDelete(a)}>
                  <Trash2 className="w-4 h-4 text-red-500" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={confirm.open}
        onClose={() => setConfirm((c) => ({ ...c, open: false }))}
        title={confirm.title}
        body={confirm.body}
        onConfirm={confirm.action}
        confirmText="Confirm"
        variant="destructive"
      />
    </div>
  );
}
