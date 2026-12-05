"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

// src/app/(student)/student/profile-security/pass-qr/page.tsx
//
// Your pass QRs. Live permission tickets (the real gate credentials a
// warden scans) + the application links. Nothing is fabricated: the list
// renders an explicit no-data state when there are no tickets yet.

import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  KeyRound,
  Loader2,
  Plus,
  QrCode,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoading } from "@/components/shared/LoadingStates";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";

// LinkButtons for the empty-state actions: the shared Button component has no
// `asChild` prop, so render a styled <a> with the same button classes.
const BTN_CLASS =
  "inline-flex items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary disabled:pointer-events-none disabled:opacity-40 active:scale-[0.98]";
const BTN_SECONDARY =
  "bg-bg-surface text-text-primary border border-border hover:bg-bg-elevated h-8 px-3";
const BTN_GHOST = "hover:bg-bg-surface text-text-secondary h-8 px-3";

function LinkBtn({
  href,
  className = "",
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${BTN_CLASS} ${BTN_SECONDARY} ${className}`}>
      {children}
    </Link>
  );
}
function GhostLink({
  href,
  className = "",
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={`${BTN_CLASS} ${BTN_GHOST} ${className}`}>
      {children}
    </Link>
  );
}

interface PassTicket {
  id: string;
  code?: string | null;
  reason?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
  qr?: string | null;
}

function statusVariant(status: string | null | undefined): "entry" | "leave" | "exit" | "offline" {
  switch ((status ?? "").toUpperCase()) {
    case "ACTIVE":
    case "APPROVED":
      return "entry";
    case "PENDING":
      return "leave";
    case "REJECTED":
    case "REVOKED":
      return "exit";
    default:
      return "offline";
  }
}

function PassQrBody() {
  const { data: catEn } = useApiResource<{
    data?: { formSchemas?: Array<{ key: string; name: string }> };
  }>("/api/config/catalog", { ttlMs: 60 * 60_000 });
  const { data, loading, error, refresh } = useApiResource<{
    success: boolean;
    data?: { items?: PassTicket[]; active?: PassTicket[] };
  }>("/api/permissions", { ttlMs: 5 * 60_000 });

  const [selected, setSelected] = useState<PassTicket | null>(null);
  const items = data?.data?.items ?? data?.data?.active ?? [];
  // Pass application forms, catalog-driven. Only link when the catalog
  // actually registered the form — never fabricate a form key.
  const ACTION_FORMS: [string, string][] = [
    ["outing_pass", "Outing Pass"],
    ["leave_request", "Leave Request"],
  ];
  const passForms = ACTION_FORMS.filter(([key]) =>
    (catEn?.data?.formSchemas ?? []).some((f) => f.key === key)
  ).map(([key, name]) => ({ key, name }));

  return (
    <div className="space-y-6 px-4 py-6 md:px-6 min-w-0">
      <div className="flex items-center gap-2">
        <KeyRound className="w-4 h-4 text-action-primary" />
        <div>
          <p className="text-sm font-semibold text-text-primary">
            Pass QRs
          </p>
          <p className="text-xs text-text-muted">
            The gate credentials wardens scan. Only the active one is valid
            at the gate.
          </p>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="flex justify-center py-10">
          <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
        </div>
      ) : error && items.length === 0 ? (
        <Card>
          <CardContent className="text-sm text-text-secondary">
            Could not load your passes. Check your connection and{" "}
            <Button
              variant="ghost"
              size="sm"
              className="inline-flex align-baseline"
              onClick={() => refresh()}
            >
              retry
            </Button>
            .
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <QrCode className="w-8 h-8 text-text-muted mx-auto mb-3" />
            <p className="text-sm text-text-secondary">
              No pass QRs yet. Apply for a leave or outing pass — the approved
              credential appears here.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {passForms.map((f) => (
                <LinkBtn key={f.key} href={`/student/permissions/new?form=${encodeURIComponent(f.key)}`}>
                  <Plus className="w-3.5 h-3.5" />
                  {f.name}
                </LinkBtn>
              ))}
              {passForms.length === 0 && (
                <LinkBtn href="/student/permissions/new">
                  <Plus className="w-3.5 h-3.5" />
                  New pass application
                </LinkBtn>
              )}
              <GhostLink href="/student/passes">All pass history</GhostLink>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => (
            <Card key={p.id} className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-sm font-medium">
                  {p.reason || "Pass"}
                </CardTitle>
                <Badge variant={statusVariant(p.status)}>{p.status ?? "UNKNOWN"}</Badge>
              </CardHeader>
              <CardContent className="space-y-1">
                <p className="text-xs text-text-muted">
                  {p.code ? `Ticket ${p.code} · ` : ""}
                  {fmtRange(p.from, p.to)}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected(p)}
                >
                  View QR
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {selected && (
        <QrModal ticket={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

function fmtRange(from?: string | null, to?: string | null): string {
  if (!from && !to) return "no time window";
  const f = from ? new Date(from).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "?";
  const t = to ? new Date(to).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "?";
  return `${f} → ${t}`;
}

function QrModal({ ticket, onClose }: { ticket: PassTicket; onClose: () => void }) {
  // Render the credential as-is when present; never fabricate a code.
  const qr = ticket.qr ?? ticket.code ?? null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pass QR"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div
        className="rounded-lg bg-bg-base p-6 w-full max-w-sm space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-text-primary">
            {ticket.reason || "Pass QR"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-text-muted hover:bg-bg-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {qr ? (
          <div className="flex flex-col items-center gap-2">
            <div className="text-xs font-mono break-all text-center text-text-secondary max-w-full">
              {qr}
            </div>
            <p className="text-xs text-text-muted">
              {ticket.status ? `Status: ${ticket.status}` : ""}
            </p>
          </div>
        ) : (
          <p className="text-sm text-text-secondary">
            This pass has no QR payload yet. It will appear here once
            approved.
          </p>
        )}
      </div>      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}

export default function PassQrPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PassQrBody />
    </Suspense>
  );
}
