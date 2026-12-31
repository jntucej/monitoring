"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
// src/app/(student)/student/coordinator/page.tsx
// Coordinator (class-CR) surface: duties card, relay inbox (release buttons),
// collect-a-concern form, and read-only view of the class's open requests.
// Only meaningful when the user has an active student_representatives row.

import { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ClassPollsPanel } from "@/components/student/dashboard/ClassPollsPanel";

interface Coordinator {
  id: string;
  studentId: string;
  scopeId: string;
  appointmentType: string;
  validTo: string;
  name: string;
}
interface RelayMsg {
  id: string;
  body: string;
  urgency: string;
  auto_release_at: string | null;
  requires_ack: boolean;
}
interface CollectiveRequest {
  id: string;
  category_code: string;
  title: string;
  status: string;
  created_at: string;
  student_id: string;
}
interface LevelIssue {
  id: string;
  topic: string;
  status: string;
  request_count: number;
  created_at: string;
}

export default function CoordinatorPage() {
  const user = useAuthStore(s => s.user);
  const [isCoord, setIsCoord] = useState<boolean | null>(null);
  const [scopeId, setScopeId] = useState<string | null>(null);
  const [relayInbox, setRelayInbox] = useState<RelayMsg[]>([]);
  const [collectiveReqs, setCollectiveReqs] = useState<CollectiveRequest[]>([]);
  const [levelIssues, setLevelIssues] = useState<LevelIssue[]>([]);
  const [collectTitle, setCollectTitle] = useState("");
  const [collectBody, setCollectBody] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Staff/faculty lane: can view + fan-out polls to target classes even
  // when not a CR themselves ("faculty admin and everyone… should select
  // the target class or multiple classes and see what's happening").
  const isStaff = ["faculty", "hod", "admin", "sysadmin", "supervisor", "principal", "vice_principal", "dean"].includes(user?.role ?? "");

  // Is this user an active coordinator? A student is a CR/ICR iff an active
  // student_representatives row names their user id. Staff viewers skip this
  // check and use the multi-class target lane instead.
  useEffect(() => {
    if (!user?.id || isStaff) {
      if (isStaff) setIsCoord(false);
      return;
    }
    fetch("/api/class-coordinators/me", { headers: getAuthHeaders(), cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        const me: Coordinator[] = d?.data?.coordinators ?? [];
        if (me.length > 0) {
          setIsCoord(true);
          setScopeId(me[0].scopeId ?? "");
        } else {
          setIsCoord(false);
        }
      })
      .catch(() => setIsCoord(false));
  }, [user?.id, isStaff]);

  // Relay inbox: unreleased relay messages naming this coordinator.
  const loadInbox = useCallback(async () => {
    if (!user?.id || !scopeId) return;
    const res = await fetch("/api/class-messages?pendingRelay=1", { headers: getAuthHeaders(), cache: "no-store" });
    const d = await res.json();
    if (d.success) setRelayInbox((d.data ?? []).filter((m: RelayMsg) => m.urgency || m.body));
  }, [user?.id, scopeId]);

  // Class's collective requests + aggregate issues (CR lane).
  const loadReqs = useCallback(async () => {
    if (!user?.id || !scopeId) return;
    const res = await fetch(`/api/class-requests?queue=class&classId=${encodeURIComponent(scopeId)}`, { headers: getAuthHeaders(), cache: "no-store" });
    const d = await res.json();
    if (d.success) {
      setCollectiveReqs(d.data?.collectiveRequests ?? []);
      setLevelIssues(d.data?.levelIssues ?? []);
    }
  }, [user?.id, scopeId]);

  useEffect(() => { void loadInbox(); void loadReqs(); }, [loadInbox, loadReqs]);

  if (isCoord === null) return <p className="text-xs text-text-muted p-2.5">Checking coordinator status…</p>;
  if (!isCoord && !isStaff) return (
    <div className="p-2.5 max-w-2xl mx-auto">
      <h1 className="text-lg font-bold text-text-primary">Class Coordinator Portal</h1>
      <p className="text-sm text-text-muted mt-2">
        You are not currently appointed as a class coordinator, and your role doesn't have
        class-poll access. This page is for students appointed as a Class Representative (CR) or
        In-Charge Representative (ICR), and for faculty/admin who manage class polls.
      </p>
    </div>
  );
  // Staff (non-CR) viewing lane: they have no class scope of their own, so
  // the poll panel runs in multi-class mode with an empty groupId — the
  // target-class picker drives where polls land.
  const panelGroupId = isCoord ? (scopeId ?? "") : "";
  const panelIsCoord = isCoord; // composer close/CSV lanes are CR-only
  const allowMultiClass = isStaff;

  async function release(id: string) {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(`/api/class-messages/${id}/release`, { method: "POST", headers: getAuthHeaders(), body: "{}" });
      const d = await res.json();
      setMsg(d.success ? { ok: true, text: "Notice released to the class." } : { ok: false, text: d.error?.message ?? "Release failed." });
      void loadInbox();
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  async function collect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/class-requests", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ classId: scopeId, category: "FACULTY", title: collectTitle, body: collectBody, raisedByRep: true, priority: "normal" }),
      });
      const d = await res.json();
      setMsg(d.success ? { ok: true, text: "Concern raised on behalf of the class." } : { ok: false, text: d.error?.message ?? "Could not raise the concern." });
      setCollectTitle(""); setCollectBody("");
      void loadReqs();
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  // Escalate a collective (rep-raised) request or the CR's own request to the
  // next authority. Never touches another student's individual request.
  async function escalate(id: string) {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(`/api/class-requests/${id}/escalate`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ reason: "Escalated by class representative" }),
      });
      const d = await res.json();
      setMsg(d.success ? { ok: true, text: "Escalated to the next authority." } : { ok: false, text: d.error?.message ?? "Escalate failed." });
      void loadReqs();
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  // Close the CR's own collective request (the CR is the requester / rep).
  async function closeOwn(id: string) {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(`/api/class-requests/${id}/resolve`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({}),
      });
      const d = await res.json();
      setMsg(d.success ? { ok: true, text: "Your collective request was closed." } : { ok: false, text: d.error?.message ?? "Could not close." });
      void loadReqs();
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <header>
        <h1 className="text-lg font-bold text-text-primary">Coordinator</h1>
        <p className="text-xs text-text-muted mt-1">Class {scopeId} · appointed</p>
      </header>

      <ContextSituationBar
        roleLabel="Student Representative"
        purpose="Release class announcements, triage batch concerns, and coordinate with faculty"
        contextLabel="Class Representative Desk"
        severity={relayInbox.length > 0 ? "warn" : "ok"}
        statusPill={relayInbox.length > 0 ? `${relayInbox.length} pending release` : "Inbox clear"}
        statusSummary={
          relayInbox.length > 0
            ? `${relayInbox.length} announcement${relayInbox.length === 1 ? "" : "s"} waiting for your approval to broadcast to the class.`
            : `Active CR for class ${scopeId}. Review relay messages or submit batch concerns.`
        }
        why="Class Representatives verify and broadcast staff announcements to class groups and represent batch academic grievances."
        primaryAction={{ label: "Class Requests", href: "/student/class-requests" }}
        secondaryAction={{ label: "Student Home", href: "/student" }}
      />

      {msg && <p className={`text-xs font-medium ${msg.ok ? "text-action-success" : "text-action-danger"}`}>{msg.text}</p>}

      {/* Relay inbox */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">Relay inbox</h2>
        {relayInbox.length === 0 ? (
          <p className="text-xs text-text-muted italic">No notices awaiting your release.</p>
        ) : (
          <ul className="space-y-2">
            {relayInbox.map(m => (
              <li key={m.id} className="space-y-2">
                <p className="text-sm text-text-primary whitespace-pre-wrap">{m.body}</p>
                <div className="flex items-center gap-2">
                  {m.urgency === "urgent" && <span className="text-[10px] font-semibold text-action-warning">URGENT</span>}
                  {m.auto_release_at && <span className="text-[10px] text-text-muted">auto-release {new Date(m.auto_release_at).toLocaleString("en-IN")}</span>}
                  <button
                    onClick={() => release(m.id)}
                    disabled={busy}
                    className="ml-auto rounded-lg bg-action-primary text-white text-xs font-semibold px-3 py-1.5 disabled:opacity-40"
                  >
                    Release
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Collect a concern */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">Collect a concern</h2>
        <p className="text-xs text-text-muted">Raise a signed collective issue on behalf of the batch.</p>
        <form onSubmit={collect} className="space-y-2">
          <label htmlFor="concern-title" className="block text-xs font-medium text-text-muted">
            Short title
          </label>
          <input
            id="concern-title"
            value={collectTitle}
            onChange={e => setCollectTitle(e.target.value)}
            maxLength={120}
            required
            aria-required="true"
            placeholder="Short title"
            className="w-full p-2.5 bg-bg-base border border-border text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-action-primary"
          />
          <label htmlFor="concern-body" className="block text-xs font-medium text-text-muted">
            What is the class's concern?
          </label>
          <textarea
            id="concern-body"
            value={collectBody}
            onChange={e => setCollectBody(e.target.value)}
            rows={2}
            required
            aria-required="true"
            placeholder="What is the class's concern?"
            className="w-full p-2.5 bg-bg-base border border-border text-sm text-text-primary resize-none focus:outline-none focus:ring-1 focus:ring-action-primary"
          />
          <button type="submit" disabled={busy || !collectTitle.trim()}
            className="rounded-lg bg-action-primary text-white text-sm font-semibold px-4 py-2 disabled:opacity-40">
            Raise concern
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">
          {isCoord ? "Class polls" : "Class polls (target classes)"}
        </h2>
        <p className="text-xs text-text-muted">
          {isCoord
            ? "Post a poll to the class (anonymous or open). Students vote from the class room; anonymous polls show only counts + percentages, open polls reveal who voted what."
            : "Select one or more target classes, post a poll, and track what's happening across your classes. Each class's CR is notified the moment you post."}
        </p>
        <ClassPollsPanel
          groupId={panelGroupId}
          isCoord={panelIsCoord}
          allowMultiClass={allowMultiClass}
        />
      </section>

      {/* CR lane sections below only make sense when the viewer is a CR */}
      {isCoord && (
        <div>
          {/* Collective requests raised by the CR (or other reps) — actionable */}
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">Collective requests</h2>
            {collectiveReqs.length === 0 ? (
              <p className="text-xs text-text-muted italic">No collective requests.</p>
            ) : (
              <ul className="space-y-2">
                {collectiveReqs.map((r) => (
                  <li key={r.id} className="rounded-lg border border-border-subtle bg-bg-surface p-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-text-primary truncate">{r.title}</p>
                        <p className="text-[10px] text-text-muted">{r.category_code} · {r.status}</p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => escalate(r.id)}
                          className="rounded bg-action-primary px-2 py-1 text-[10px] font-semibold text-white disabled:opacity-50"
                        >
                          Escalate
                        </button>
                        {r.student_id === user?.id && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => closeOwn(r.id)}
                            className="rounded border border-border-subtle px-2 py-1 text-[10px] font-semibold text-text-secondary disabled:opacity-50"
                          >
                            Close mine
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Aggregate class-level issues (read-only; escalate via collective requests) */}
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">Class-level issues</h2>
            {levelIssues.length === 0 ? (
              <p className="text-xs text-text-muted italic">No open class-level issues.</p>
            ) : (
              <ul className="space-y-1.5">
                {levelIssues.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2">
                    <span className="text-xs text-text-primary truncate">
                      {i.topic} <span className="text-text-muted">({i.request_count} requests)</span>
                    </span>
                    <span className="text-[10px] text-text-muted shrink-0">{i.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
