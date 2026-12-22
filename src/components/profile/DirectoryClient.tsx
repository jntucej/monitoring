// src/components/profile/DirectoryClient.tsx
"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Search, Mail, Phone, MapPin, ShieldCheck, ArrowUpRight, RefreshCcw, X } from "lucide-react";
import { PersonLink } from "@/components/profile/PersonLink";

interface DirectoryEntry {
  userId: string;
  name: string;
  role: string;
  officialEmail: string | null;
  officialPhone: string | null;
  office: string | null;
  department: string | null;
  escalationContact: string | null;
}

export function DirectoryClient() {
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<DirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDirectory = (q: string, cancelled: boolean = false) => {
    setLoading(true);
    fetch(`/api/directory?q=${encodeURIComponent(q)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((json) => {
        if (cancelled) return;
        setEntries(json?.data?.directory ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("Directory unavailable.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
  };

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => fetchDirectory(query, cancelled), 200);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query]);

  const handleRetry = () => {
    setError(null);
    fetchDirectory(query);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-text-primary">Contact Directory</h1>
        <p className="mt-1 text-xs text-text-muted">
          Official institutional contact details. Personal contact information is not listed.
        </p>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, role or email…"
          className="w-full rounded-xl border border-border bg-bg-elevated py-2.5 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-action-primary/50 focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse rounded-xl border border-border bg-bg-elevated h-12" />
          ))}
          <p className="text-sm text-text-muted">Loading contacts…</p>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
          <p className="text-sm text-amber-800">{error}</p>
          <button
            onClick={handleRetry}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:text-action-primary/80"
          >
            <RefreshCcw className="h-3 w-3" /> Try again
          </button>
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-border bg-bg-sunken p-5 text-center">
          <p className="text-sm text-text-muted">No contacts match your search.</p>
          {query && (
            <button
              onClick={() => setQuery("")}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:text-action-primary/80"
            >
              <X className="h-3 w-3" /> Clear search
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-2.5">
          {entries.map((e) => (
            <li
              key={e.userId}
              className="flex items-start gap-3 rounded-xl border border-border bg-bg-elevated p-3.5"
            >
              {/* Avatar */}
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-action-primary/10 text-sm font-bold text-action-primary">
                {e.name?.[0] ?? "?"}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <PersonLink userId={e.userId} name={e.name} role={e.role} className="text-sm font-semibold" />
                  <span className="shrink-0 rounded bg-bg-sunken px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-text-muted">
                    {e.role}
                  </span>
                </div>
                {e.department && (
                  <p className="mt-0.5 text-[11px] text-text-muted">{e.department}</p>
                )}
                {/* Contact actions */}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {e.office && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-text-muted">
                      <MapPin className="h-3 w-3" />
                      {e.office}
                    </span>
                  )}
                  {e.officialEmail && (
                    <a
                      href={`mailto:${e.officialEmail}`}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-text-primary hover:text-action-primary"
                    >
                      <Mail className="h-3 w-3" />
                      {e.officialEmail}
                    </a>
                  )}
                  {e.officialPhone && (
                    <a
                      href={`tel:${e.officialPhone}`}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-text-primary hover:text-action-primary"
                    >
                      <Phone className="h-3 w-3" />
                      {e.officialPhone}
                    </a>
                  )}
                </div>
              </div>
              {/* Escalation */}
              {e.escalationContact && (
                <div className="flex shrink-0 flex-col items-end gap-1 text-[10px] text-text-muted">
                  <span className="inline-flex items-center gap-1">
                    <ArrowUpRight className="h-3 w-3" />
                    Escalation
                  </span>
                  <Link
                    href={`/profile/${e.escalationContact}`}
                    className="inline-flex items-center gap-1 rounded bg-bg-sunken px-1.5 py-0.5 font-medium text-text-primary hover:bg-action-primary/10"
                  >
                    <ShieldCheck className="h-3 w-3" />
                    Principal
                  </Link>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
