"use client";

import { useEffect, useState } from "react";
import { Loader2, Check, Copy, Share2, Building2 } from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import {
  BLOCK_LABELS,
  type GenderBlock,
} from "@/lib/mess/block-categorization";

interface PeriodInfo {
  messDayId: string;
  mealDate: string;
  mealType: string;
}

interface PrefResponse {
  data?: {
    period: PeriodInfo | null;
    myPreference: {
      primaryItem: string;
      willBePresent: boolean;
      subItemIds: string[];
    } | null;
  };
}

interface RegisterResponse {
  registered: boolean;
  tokenIssued: boolean;
  block: GenderBlock;
  blockLabel: string;
  rollNo?: string;
  name?: string;
  scanLink?: string;
  studentScanLink?: string;
  reason?: string;
}

type RegState = "idle" | "busy" | "done" | "error";

export function MessRegisterCard() {
  const { data, error, loading } = useApiResource<PrefResponse>(
    "/api/mess/preference",
    {
      ttlMs: 60_000,
    },
  );

  const period = data?.data?.period ?? null;
  const myPref = data?.data?.myPreference;

  const [present, setPresent] = useState(myPref ? myPref.willBePresent : true);
  const [primaryItem, setPrimaryItem] = useState(myPref?.primaryItem ?? "VEG");
  const [state, setState] = useState<RegState>("idle");
  const [result, setResult] = useState<RegisterResponse | null>(null);
  const [errMsg, setErrMsg] = useState("");
  const [copied, setCopied] = useState(false);

  // Keep present/primaryItem in sync if the preference loads late.
  useEffect(() => {
    if (myPref) {
      setPresent(myPref.willBePresent);
      setPrimaryItem(myPref.primaryItem);
    }
  }, [myPref]);

  async function submit() {
    if (!period) return;
    setState("busy");
    setResult(null);
    setErrMsg("");
    try {
      const res = await fetch("/api/mess/register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messDayId: period.messDayId,
          primaryItem,
          willBePresent: present,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setResult(json.data as RegisterResponse);
        setState("done");
      } else {
        // fail() returns { error: code, message }, ok() returns { data }.
        setErrMsg(
          typeof json?.message === "string"
            ? json.message
            : "Registration failed",
        );
        setState("error");
      }
    } catch {
      setErrMsg("Network error");
      setState("error");
    }
  }

  function copyLink() {
    if (!result?.scanLink) return;
    void navigator.clipboard
      .writeText(result.scanLink)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-4 text-sm text-text-muted">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading your meal slot…
      </div>
    );
  }

  if (error || !period) {
    return (
      <div className="p-4 text-sm text-text-muted">
        No open meal day to register for right now.
      </div>
    );
  }

  // Already registered + token available → just show the share link.
  if (state === "done" && result) {
    return (
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-2 text-emerald-500">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15">
            <Check className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-semibold">
              {present ? "Registered" : "Opted out"} for {period.mealType} on{" "}
              {period.mealDate}
            </p>
            <p className="text-xs text-text-muted">
              {result.blockLabel ?? BLOCK_LABELS[result.block]}
              {result.reason ? ` • ${result.reason}` : ""}
            </p>
          </div>
        </div>

        {result.scanLink && (
          <div className="rounded-lg border bg-bg-surface p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-text-muted">
              <Share2 className="h-3.5 w-3.5" /> Scanner link (share with your
              counter / caretaker)
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-bg-surface px-2 py-1.5 font-mono text-[11px]">
                {result.scanLink.replace(/^http:\/\/localhost:\d+/, "")}
              </code>
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex items-center gap-1 rounded-md bg-action-primary px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-text-muted">
              Anyone with this link opens the counter scanner for{" "}
              <span className="font-medium text-text-primary">
                {result.blockLabel}
              </span>{" "}
              and can scan you. You get green only when your token is actually
              scanned.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={submit}
          className="text-xs font-medium text-text-muted hover:underline"
        >
          Re-register
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-action-primary/10">
          <Building2 className="h-4 w-4 text-primary" />
        </div>
        <div>
          <p className="text-sm font-semibold">
            {period.mealType} · {period.mealDate}
          </p>
          <p className="text-xs text-text-muted">
            Register before your token becomes scannable
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="present"
            checked={present}
            onChange={() => setPresent(true)}
            className="accent-primary"
          />
          I&apos;ll eat
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name="present"
            checked={!present}
            onChange={() => setPresent(false)}
            className="accent-primary"
          />
          Skip this meal
        </label>
      </div>

      {present && (
        <div className="flex items-center gap-4">
          <span className="text-xs font-medium text-text-muted">Meal type</span>
          <div className="flex gap-2">
            {["VEG", "NON_VEG"].map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setPrimaryItem(item)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  primaryItem === item
                    ? "border-primary bg-action-primary/10 text-primary"
                    : "border-border text-text-muted hover:bg-bg-surface"
                }`}
              >
                {item === "VEG" ? "Veg" : "Non-veg"}
              </button>
            ))}
          </div>
        </div>
      )}

      {state === "error" && <p className="text-xs text-red-500">{errMsg}</p>}

      <button
        type="button"
        onClick={submit}
        disabled={state === "busy"}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-action-primary px-4 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
      >
        {state === "busy" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Registering…
          </>
        ) : (
          <>
            <Building2 className="h-4 w-4" />{" "}
            {state === "idle"
              ? "Register for this meal"
              : "Update registration"}
          </>
        )}
      </button>
    </div>
  );
}
