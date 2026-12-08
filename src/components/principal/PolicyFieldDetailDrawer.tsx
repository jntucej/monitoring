"use client";

/**
 * PolicyFieldDetailDrawer — the FieldDetail drill-down for a governed policy
 * row (a regulation, fee slab, routing rule, retention rule, playbook, or
 * governance-matrix action).
 *
 * It is the "field detail" half of the publish flow described in the spec:
 *   1. Field detail — policy_version, effective_window, status, scope,
 *      rollback pointer, and the live publish authority (eligible roles +
 *      required approver count) exactly as the governance matrix reports it.
 *   2. Lint + Dry-Run — hands off to the existing PolicyDryRunDrawer (the
 *      linter checklist + impact delta). Publish stays disabled until the
 *      dry-run verifies.
 *   3. Publish / Rollback — hands off to the existing StepUpModal quorum
 *      flow, which enforces the two-person signature server-side.
 *
 * Zero hardcoding: every field below is read from `/api/principal/state`
 * (`activePolicies`) and the catalog (`principalOsPolicy.quorumActions`).
 * The per-field Steward → Owner → Custodian assignment is NOT in the live
 * policy registry yet; it is surfaced honestly as "not configured" and
 * tracked in .agent/gap-filler/GAP_ANALYSIS.md rather than invented here.
 */

import { Drawer } from "@/components/ui/drawer";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Shield,
  GitBranch,
  Rocket,
  Lock,
  CheckCircle2,
  AlertTriangle,
  ScrollText,
  Clock,
  Fingerprint,
  Users,
} from "lucide-react";

export interface PolicyRowView {
  key: string;
  domain: string;
  version: number;
  status: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  scopeSummary: string | null;
  hasRollback: boolean;
}

export interface PolicyQuorumView {
  key: string;
  requiredApprovers: number;
  eligibleRoles: string[];
  isImmutableMetaRule: boolean;
}

export interface PolicyFieldDetailDrawerProps {
  policy: PolicyRowView | null;
  onClose: () => void;
  /** Governance raws for this policy's action key, when present. */
  quorum?: PolicyQuorumView | null;
  onDryRun: (domain: string, key: string) => void;
  onPublish: (policy: PolicyRowView) => void;
  onRollback: (policy: PolicyRowView) => void;
}

function Field({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 border-b border-border/60 py-1.5 text-xs last:border-0">
      <dt className="text-text-muted">{label}</dt>
      <dd className={`min-w-0 break-words text-text-primary ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

function fmtDate(v: string | null): string {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function PolicyFieldDetailDrawer({
  policy,
  onClose,
  quorum,
  onDryRun,
  onPublish,
  onRollback,
}: PolicyFieldDetailDrawerProps) {
  const verified = policy?.status === "DRY_RUN_VERIFIED";
  const active = policy?.status === "ACTIVE";

  return (
    <Drawer
      isOpen={policy !== null}
      onClose={onClose}
      placement="right"
      title="Policy Field Detail"
    >
      {policy && (
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <ScrollText className="size-4 text-action-primary" />
            <span className="font-mono text-sm font-semibold text-text-primary">{policy.key}</span>
            <Badge variant={active ? "success" : verified ? "dayout" : "offline"}>
              {policy.status}
            </Badge>
            {quorum?.isImmutableMetaRule && (
              <Badge variant="error">
                <Lock className="size-3" /> META-LOCKED
              </Badge>
            )}
          </div>

          {/* 1 · Field detail */}
          <section className="rounded-lg border border-border bg-bg-surface p-3">
            <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-text-primary">
              <Fingerprint className="size-3.5" /> Version &amp; Effective Window
            </h3>
            <dl>
              <Field label="Domain" value={policy.domain} mono />
              <Field
                label="policy_version"
                value={<span className="tabular-nums">v{policy.version}</span>}
                mono
              />
              <Field
                label="effective_window"
                value={
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3 text-text-muted" />
                    {fmtDate(policy.effectiveFrom)}
                    <span className="text-text-muted">→</span>
                    {policy.effectiveTo ? fmtDate(policy.effectiveTo) : "open-ended"}
                  </span>
                }
              />
              <Field label="Scope" value={policy.scopeSummary ?? "Global (no scope filter)"} />
              <Field
                label="Rollback"
                value={
                  policy.hasRollback ? (
                    <span className="inline-flex items-center gap-1 text-action-success">
                      <GitBranch className="size-3" /> Rollback pointer present
                    </span>
                  ) : (
                    <span className="text-text-muted">No rollback pointer</span>
                  )
                }
              />
            </dl>
          </section>

          {/* 2 · Publish authority (live governance matrix) */}
          <section className="rounded-lg border border-border bg-bg-surface p-3">
            <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-text-primary">
              <Users className="size-3.5" /> Publish Authority
            </h3>
            {quorum ? (
              <dl>
                <Field
                  label="Quorum"
                  value={
                    <span className="inline-flex items-center gap-1">
                      {quorum.requiredApprovers === 1 ? (
                        <CheckCircle2 className="size-3 text-action-success" />
                      ) : (
                        <Lock className="size-3 text-action-danger" />
                      )}
                      {quorum.requiredApprovers}-person
                    </span>
                  }
                />
                <Field
                  label="Eligible roles"
                  value={quorum.eligibleRoles.length ? quorum.eligibleRoles.join(" · ") : "—"}
                />
              </dl>
            ) : (
              <dl>
                <Field label="Quorum" value="Not mapped in governance_matrix for this action key" />
                <Field label="Eligible roles" value="Principal / quorum (server-enforced)" />
              </dl>
            )}
            {/* Honest gap, not invented: per-field custody chain is not yet a
                column on the policy registry. Tracked in GAP_ANALYSIS.md. */}
            <p className="mt-1.5 flex items-start gap-1.5 text-[10px] text-text-muted">
              <AlertTriangle className="mt-0.5 size-3 shrink-0" />
              Per-field Steward → Owner → Custodian assignment is not configured in
              the live policy registry yet; publish authority is shown from the
              governance matrix above.
            </p>
          </section>

          {/* 3 · Guarded actions — lint/dry-run first, then StepUp publish */}
          <section className="space-y-1.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
              <Shield className="size-3.5" /> Guarded Actions
            </h3>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onPress={() => onDryRun(policy.domain, policy.key)}>
                <Shield className="size-3.5" /> Lint &amp; Dry-Run
              </Button>
              {active && policy.hasRollback && (
                <Button size="sm" variant="secondary" onPress={() => onRollback(policy)}>
                  <GitBranch className="size-3.5" /> Rollback
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                disabled={!verified}
                onPress={() => onPublish(policy)}
              >
                <Rocket className="size-3.5" /> {verified ? "Publish" : "Publish after Dry-Run"}
              </Button>
            </div>
            {!verified && (
              <p className="text-[10px] text-text-muted">
                Publish stays disabled until the linter + impact dry-run verify this version.
              </p>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}
