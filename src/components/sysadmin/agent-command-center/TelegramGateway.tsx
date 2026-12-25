"use client";

/**
 * Telegram Gateway tab (agent-command-center) — consolidated from the retired
 * white /sysadmin/bot page on 2026-12-25. Same backend, dark surface:
 *   - KPI strip (total / linked / verified / unverified students)
 *   - Sync emails → Telegram, generate batch pairing links
 *   - Per-student link/verify actions against /api/bot/telegram-sync +
 *     /api/bot/telegram-verify
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bot,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  ShieldCheck,
  Link as LinkIcon,
  CheckCircle2,
  XCircle,
  Clock,
  KeyRound,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { TelemetryKpiCard } from "@/components/dashboard/UnifiedDashboardWidgets";

interface TelegramStudent {
  id: string;
  uniqueId: string;
  name: string;
  email: string;
  phone: string | null;
  telegramChatId: string | null;
  telegramUserId: string | null;
  telegramVerifiedAt: string | null;
  telegramLastSeenAt: string | null;
  isLinked: boolean;
  isVerified: boolean;
}

interface BotSummary {
  total: number;
  linked: number;
  verified: number;
  unverified: number;
}

export default function TelegramGateway({ refreshSignal = 0 }: { refreshSignal?: number }) {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [generatingLinks, setGeneratingLinks] = useState(false);
  const [students, setStudents] = useState<TelegramStudent[]>([]);
  const [summary, setSummary] = useState<BotSummary>({ total: 0, linked: 0, verified: 0, unverified: 0 });
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState<{ kind: "info" | "error" | "success"; text: string } | null>(null);
  const [verifyBusy, setVerifyBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      const q = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : "";
      const res = await fetch(`/api/bot/telegram-sync${q}`, { cache: "no-store" });
      const json = await res.json();
      const data = json?.data ?? json;
      setStudents(Array.isArray(data?.students) ? data.students : []);
      setSummary({
        total: data?.summary?.total ?? 0,
        linked: data?.summary?.linked ?? 0,
        verified: data?.summary?.verified ?? 0,
        unverified: data?.summary?.unverified ?? 0,
      });
    } catch {
      setMessage({ kind: "error", text: "Failed to load Telegram gateway data." });
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load, refreshSignal]);

  const handleSyncEmails = async () => {
    setSyncing(true);
    setMessage(null);
    try {
      const res = await fetch("/api/bot/telegram-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_emails" }),
      });
      const json = await res.json();
      setMessage({ kind: res.ok ? "success" : "error", text: res.ok ? `Synced ${json?.data?.syncedCount ?? 0} student profiles to Telegram.` : json?.error ?? "Sync failed." });
      await load();
    } catch {
      setMessage({ kind: "error", text: "Sync failed." });
    } finally {
      setSyncing(false);
    }
  };

  const handleGenerateLinks = async () => {
    setGeneratingLinks(true);
    setMessage(null);
    try {
      const res = await fetch("/api/bot/telegram-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_batch_links" }),
      });
      const json = await res.json();
      setMessage({ kind: res.ok ? "success" : "error", text: res.ok ? `Generated ${json?.data?.links?.length ?? 0} batch pairing links.` : json?.error ?? "Link generation failed." });
    } catch {
      setMessage({ kind: "error", text: "Link generation failed." });
    } finally {
      setGeneratingLinks(false);
    }
  };

  const handleVerify = async (studentId: string) => {
    setVerifyBusy(studentId);
    try {
      const res = await fetch("/api/bot/telegram-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      const json = await res.json();
      setMessage({ kind: res.ok ? "success" : "error", text: res.ok ? "Telegram account verified." : json?.error ?? "Verify failed." });
      await load();
    } catch {
      setMessage({ kind: "error", text: "Verify failed." });
    } finally {
      setVerifyBusy(null);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) =>
        s.uniqueId.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        (s.email && s.email.toLowerCase().includes(q)),
    );
  }, [students, query]);

  return (
    <div className="space-y-5">
      <ContextSituationBar
        roleLabel="System Admin"
        contextLabel="Telegram Outpass Bot Gateway"
        purpose="Monitor Telegram notification bot pairing status, student linkage verification, and outbound gate pass delivery queues."
        statusSummary={`${summary?.linked ?? 0} students paired with Telegram bot notifications across campus departments.`}
        why="Instant Telegram push delivery ensures students receive immediate outpass decisions, curfew warnings, and gate validation tokens."
        primaryAction={{ label: "Announcements Desk", href: "/sysadmin/announcements" }}
        secondaryAction={{ label: "Agent Overview", href: "/sysadmin/agent-command-center" }}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative w-full md:max-w-xs">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search roll, name, or email…"
            className="surface-card w-full rounded-lg py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSyncEmails}
            disabled={syncing || loading}
            className="surface-card flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync Emails to Telegram
          </button>
          <button
            type="button"
            onClick={handleGenerateLinks}
            disabled={generatingLinks || loading}
            className="flex items-center gap-1.5 rounded-lg bg-[color:var(--color-sys-primary)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Generate Batch Links
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <TelemetryKpiCard label="Total Students" value={(summary.total || 0).toLocaleString()} delta="enrolled" sub="Campus directory" tone="navy" segments={4} />
        <TelemetryKpiCard label="Linked to Telegram" value={(summary.linked || 0).toLocaleString()} delta={summary.total > 0 ? `${Math.round((summary.linked / summary.total) * 100)}%` : "0%"} sub="Bot paired" tone="indigo" segments={4} />
        <TelemetryKpiCard label="Verified Accounts" value={(summary.verified || 0).toLocaleString()} delta="push ready" sub="Active" tone="emerald" segments={4} />
        <TelemetryKpiCard label="Unverified" value={(summary.unverified || 0).toLocaleString()} delta="needs action" sub="Pending link" tone="amber" segments={4} />
      </div>

      {message && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${message.kind === "error" ? "border-red-500/40 text-red-400" : "border-emerald-500/40 text-emerald-400"}`}>
          {message.text}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-[color:var(--color-sys-border)]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[color:var(--color-sys-surface-muted)] text-[11px] uppercase tracking-wider text-text-muted">
            <tr>
              <th className="px-3 py-2">Student</th>
              <th className="px-3 py-2">Link</th>
              <th className="px-3 py-2">Verified</th>
              <th className="px-3 py-2">Last Seen</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[color:var(--color-sys-border)]">
            {filtered.slice(0, 50).map((s) => (
              <tr key={s.id} className="hover:bg-[color:var(--color-sys-surface-muted)]">
                <td className="px-3 py-2">
                  <div className="font-medium">{s.name}</div>
                  <div className="text-text-muted">{s.uniqueId}</div>
                </td>
                <td className="px-3 py-2">{s.isLinked ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-amber-400" />}</td>
                <td className="px-3 py-2">{s.isVerified ? <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> : <Clock className="h-3.5 w-3.5 text-text-muted" />}</td>
                <td className="px-3 py-2 text-text-muted">{s.telegramLastSeenAt ? new Date(s.telegramLastSeenAt).toLocaleDateString() : "—"}</td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => handleVerify(s.id)}
                    disabled={s.isVerified || verifyBusy === s.id}
                    className="inline-flex items-center gap-1 rounded border border-[color:var(--color-sys-border)] px-2 py-1 text-[11px] font-medium disabled:opacity-40"
                  >
                    <KeyRound className="h-3 w-3" />
                    {verifyBusy === s.id ? "Verifying…" : "Verify"}
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && !loading && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-text-muted">No students match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
