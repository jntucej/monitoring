"use client";

/**
 * HostellerGateTicket — the hosteller's gate ticket (replaces the old
 * pass/quarta flow). Three ticket types:
 *
 *   day-out        → out and back same day (no overnight, mess on)
 *   home-out       → home or guardian address, overnight allowed
 *   overnight-out  → off-campus overnight (family/medical)
 *
 * From / To / Address are AUTO-FILLED from the student's profile (guardian
 * address imported at onboarding); the student only picks the ticket type
 * and confirms the window. On submit the ticket enters the warden chain
 * (caretaker → deputy_warden → hostel_manager → principal) via
 * /api/permissions (workflowType=hostel). The warden confirms; if the
 * ticket stalls past SLA it escalates up the chain automatically
 * (the escalation-ladder `gate_pass` domain handles that).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  MapPin,
  User,
  Loader2,
  CheckCircle2,
  Ticket,
  Send,
  ShieldCheck,
  History,
} from "lucide-react";
import { getAuthHeaders, cn } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

// ── ticket types ──────────────────────────────────────────────────────────
type TicketType = "day-out" | "home-out" | "overnight-out";

const TICKET_TYPES: Record<
  TicketType,
  { label: string; sub: string; passType: string; maxHours: number }
> = {
  "day-out": {
    label: "Day Out",
    sub: "Out & back same day · mess on",
    passType: "local_outing",
    maxHours: 12,
  },
  "home-out": {
    label: "Home Out",
    sub: "Home / guardian address · overnight ok",
    passType: "outpass_home",
    maxHours: 48,
  },
  "overnight-out": {
    label: "Overnight Out",
    sub: "Off-campus overnight",
    passType: "overnight_out",
    maxHours: 48,
  },
};

// ── data shapes from /api/student/pass-profile ───────────────────────────
interface Profile {
  persona: string;
  roll: string | null;
  name: string | null;
  guardian: {
    address: string | null;
    city: string | null;
    pincode: string | null;
    mobile: string | null;
    email: string | null;
    fatherName: string | null;
  };
  warden: { name: string; role: string } | null;
  activeTickets: Array<{
    ticketNumber: string;
    type: string;
    from: string | null;
    to: string | null;
    stage: string;
    status: string;
    description: string | null;
    wardenConfirmedAt: string | null;
  }>;
}

function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function HostellerGateTicket() {
  const { addToast } = useUIStore();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [type, setType] = useState<TicketType>("day-out");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    fetch("/api/student/pass-profile", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const p = j?.data as Profile | undefined;
        if (p) {
          setProfile(p);
          // Auto-fill address from the imported guardian profile.
          setAddress(p.guardian?.address ?? "");
          // Auto-fill a sensible from/to: depart 5pm, back 7pm (day-out) or 24h (overnight).
          const now = new Date();
          const dep = new Date(now);
          dep.setHours(17, 0, 0, 0);
          const back = new Date(dep);
          back.setHours(back.getHours() + TICKET_TYPES["day-out"].maxHours);
          setFrom(toLocalInput(dep));
          setTo(toLocalInput(back));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pick = useCallback((t: TicketType) => {
    setType(t);
    const now = new Date();
    const dep = new Date(now);
    dep.setHours(17, 0, 0, 0);
    const back = new Date(dep);
    back.setHours(back.getHours() + TICKET_TYPES[t].maxHours);
    setFrom(toLocalInput(dep));
    setTo(toLocalInput(back));
  }, []);

  const activeTickets = profile?.activeTickets ?? [];
  const hasPending = activeTickets.some((t) => t.status === "PENDING");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !from || !to) return;
    setSubmitting(true);
    try {
      const cfg = TICKET_TYPES[type];
      const res = await fetch("/api/permissions", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowType: "hostel",
          passType: cfg.passType,
          reason: `${cfg.label} ticket (${profile.roll ?? "student"})`,
          description: address,
          fromDateTime: new Date(from).toISOString(),
          toDateTime: new Date(to).toISOString(),
        }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.data?.ticketNumber) {
        addToast({
          variant: "success",
          title: "Ticket submitted",
          message: `${body.data.ticketNumber} · awaiting warden confirmation.`,
        });
        load(); // refresh tickets
      } else {
        addToast({
          variant: "error",
          title: "Submit failed",
          message: body?.error?.message ?? "Could not submit ticket.",
        });
      }
    } catch {
      addToast({
        variant: "error",
        title: "Network error",
        message: "Check your connection.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const chain = useMemo(
    () => ["Caretaker", "Deputy Warden", "Hostel Manager", "Principal"],
    [],
  );

  return (
    <WidgetBoundary name="hosteller-gate-ticket">
      <div className="rounded-xl border border-border bg-bg-elevated p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-action-primary" />
            <h3 className="text-sm font-semibold text-text-primary">
              Gate Ticket
            </h3>
          </div>
          {profile?.warden && (
            <span className="inline-flex items-center gap-1 text-[10px] text-text-muted">
              <ShieldCheck className="h-3 w-3" /> Warden: {profile.warden.name}
            </span>
          )}
        </div>

        <p className="mb-3 text-[11px] text-text-muted">
          Pick a ticket type. From / To / Address are pre-filled — confirm the
          window and submit. The warden confirms; if it stalls it escalates up
          the chain.
        </p>

        {/* Ticket type selector */}
        <div className="grid grid-cols-3 gap-1.5 mb-3">
          {(Object.keys(TICKET_TYPES) as TicketType[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => pick(t)}
              className={cn(
                "rounded-lg border px-2 py-2 text-left text-xs transition",
                type === t
                  ? "border-action-primary bg-action-primary/10 text-text-primary"
                  : "border-border bg-bg-base text-text-secondary hover:bg-bg-surface",
              )}
            >
              <span className="font-semibold block">
                {TICKET_TYPES[t].label}
              </span>
              <span className="mt-0.5 block text-[10px] text-text-muted">
                {TICKET_TYPES[t].sub}
              </span>
            </button>
          ))}
        </div>

        {/* Auto-filled window + address */}
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-text-muted">
                <Clock className="h-3 w-3" /> Out at *
              </label>
              <input
                type="datetime-local"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                required
                className="w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-medium text-text-muted">
                <Clock className="h-3 w-3" /> Return by *
              </label>
              <input
                type="datetime-local"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                required
                className="w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-text-muted">
              <MapPin className="h-3 w-3" /> Destination address (auto-filled)
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Guardian / home address"
              className="w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none"
            />
          </div>

          {profile?.guardian?.mobile && (
            <div className="flex items-center gap-1.5 text-[11px] text-text-muted">
              <User className="h-3 w-3" />
              <span>
                Contact:{" "}
                {profile.guardian.fatherName
                  ? profile.guardian.fatherName + " · "
                  : ""}
                {profile.guardian.mobile}
                {profile.guardian.email ? ` · ${profile.guardian.email}` : ""}
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || hasPending || !from || !to}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-action-primary px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {hasPending
              ? "Ticket pending warden"
              : `Submit ${TICKET_TYPES[type].label} for warden`}
          </button>
          {hasPending && (
            <p className="text-center text-[11px] text-text-muted">
              You already have a ticket with the warden. Submit a new one once
              it's resolved.
            </p>
          )}
        </form>

        {/* Escalation chain (always visible so the student knows who acts) */}
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
            <ShieldCheck className="h-3 w-3" /> Warden confirmation chain
          </p>
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            {chain.map((c, i) => (
              <span key={c} className="inline-flex items-center gap-1">
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5",
                    i === 0
                      ? "bg-action-primary/15 text-text-primary"
                      : "bg-bg-base text-text-muted",
                  )}
                >
                  {c}
                </span>
                {i < chain.length - 1 && (
                  <span className="text-text-muted">→</span>
                )}
              </span>
            ))}
          </div>
        </div>

        {/* Active / pending tickets */}
        {activeTickets.length > 0 && (
          <div className="mt-4 border-t border-border pt-3">
            <p className="mb-2 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              <History className="h-3 w-3" /> Your tickets
            </p>
            <ul className="space-y-1.5">
              {activeTickets.map((t) => (
                <li
                  key={t.ticketNumber}
                  className="flex items-center justify-between rounded-lg border border-border bg-bg-base px-2.5 py-1.5 text-xs"
                >
                  <span className="font-medium text-text-primary">
                    {t.ticketNumber}
                  </span>
                  <span
                    className={cn(
                      "flex items-center gap-1",
                      t.status === "APPROVED"
                        ? "text-action-success"
                        : "text-amber-500",
                    )}
                  >
                    {t.status === "APPROVED" ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    {t.status === "APPROVED"
                      ? "Confirmed by warden"
                      : `At: ${t.stage}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </WidgetBoundary>
  );
}

export default HostellerGateTicket;
