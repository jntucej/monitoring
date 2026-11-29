"use client";

/**
 * StudentHostelMess — the reference's Hostel & Mess module (live version).
 *
 * Left card: the offline-cached outing pass QR + live curfew deadline watch
 * (deadline_watches, falling back to the pass return window) + the 5-step
 * authorization chain (governance_matrix, from catalog.passTypes.approvalFlow)
 * + a non-blocking UNMATCHED_EXIT/UNMATCHED_ENTRY reconciliation notice when
 * present (state.gate.anomalyTag).
 *
 * Right card: the monthly mess ledger (real /api/student/mess-bill: meals
 * served x the catalog's daily rate, with opt-out cutoff) + the schema-driven
 * "Apply Mess Rebate" CTA whose day-floor text reads the catalog's
 * facilitiesConfig.messRebateMinConsecutiveDays — zero hardcoded rates.
 *
 * Nothing here hardcodes a mess rate, a rebate floor, a curfew time, or an
 * approval role: all policy values are catalog/DB rows.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ActivePassQrCard } from "@/components/student/ActivePassQrCard";
import { SchemaFormDrawer } from "@/components/student/SchemaFormDrawer";
import { UtensilsCrossed, Info } from "lucide-react";
import { useStudentState } from "@/hooks/useStudentState";
import { useCatalog } from "@/hooks/useCatalog";
import { useApiResource } from "@/hooks/useApiResource";

type DrawerForm = "outing_pass" | "mess_rebate";

interface MessBill {
  month: string;
  mealRateInr: number;
  totalServed: number;
  totalAmount: number;
  cutoffTime?: string;
}

export function StudentHostelMess() {
  const { state, loading, error } = useStudentState();
  const { catalog } = useCatalog();
  const [openForm, setOpenForm] = useState<DrawerForm | null>(null);

  const bill = useApiResource<{ success: boolean; data: MessBill }>(
    "/api/student/mess-bill",
    { enabled: !loading, ttlMs: 300_000 },
  );

  if (loading) {
    return (
      <div className="flex min-h-48 items-center justify-center p-4 text-sm text-text-secondary">
        Loading your hostel &amp; mess state…
      </div>
    );
  }
  if (!state || error) {
    return (
      <div className="rounded-2xl border border-border bg-bg-surface p-6 text-sm text-text-secondary">
        No hostel state available ({error ?? "not loaded"}).
      </div>
    );
  }

  const { identity, gate } = state;
  const mess: MessBill | null = bill.data?.data ?? null;
  const rebateDays = catalog?.facilitiesConfig?.messRebateMinConsecutiveDays ?? null;
  const dailyRate = catalog?.facilitiesConfig?.messDailyRateInr ?? null;

  const formKeys = catalog?.formSchemas?.map((f) => f.key) ?? [];
  const canRebate = formKeys.includes("mess_rebate");

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold text-text-primary">Hostel &amp; Mess</h1>
        <p className="text-sm text-text-secondary">
          {identity.isResidential
            ? `Hostel ${identity.section ?? ""} · offline-cached pass QR · live curfew watch · mess ledger`
            : "You are registered as a day scholar — hostel pass &amp; mess modules are inactive for your persona."}
        </p>
      </div>

      {identity.isResidential ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: active pass QR + curfew + 5-step chain + reconciliation */}
          <div className="lg:col-span-7 rounded-2xl border border-border bg-bg-surface p-5 shadow-sm space-y-5">
            {gate.anomalyTag && (
              <div className="flex items-start gap-3 rounded-xl border border-sky-300 bg-sky-50 p-3.5">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
                <div className="text-xs">
                  <p className="font-semibold text-sky-900">
                    Non-Blocking Gate Reconciliation
                  </p>
                  <p className="mt-0.5 text-sky-700">{gate.anomalyTag}</p>
                </div>
              </div>
            )}

            {gate.activePass ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold text-text-primary">
                      Active Gate Pass · {gate.activePass.reason || "Outing"}
                    </p>
                    <p className="text-xs text-text-muted">{gate.activePass.status.replace(/_/g, " ")}</p>
                  </div>
                  <Button variant="primary" size="sm" onClick={() => setOpenForm(openForm === "mess_rebate" ? "outing_pass" : "mess_rebate")}>
                    + New Outing / Home Pass
                  </Button>
                </div>
                <ActivePassQrCard state={state} />
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-text-secondary">
                  No active gate pass. Start a request from the drawer — the 5-step
                  authorization chain and curfew watch appear here once approved.
                </p>
                <Button variant="secondary" size="sm" onClick={() => setOpenForm(openForm === "mess_rebate" ? "outing_pass" : "mess_rebate")}>
                  + Request Outing / Home Pass
                </Button>
              </div>
            )}
          </div>

          {/* Right: monthly mess ledger + rebate CTA */}
          <div className="lg:col-span-5 rounded-2xl border border-border bg-bg-surface p-5 shadow-sm flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-text-primary">Monthly Mess Ledger</h3>
                <p className="text-xs text-text-muted mt-0.5">
                  {dailyRate != null
                    ? `₹${dailyRate}/day · rebate floor ≥${rebateDays ?? "—"} consecutive days (catalog)`
                    : "Mess rate not configured yet"}
                </p>
              </div>

              {bill.loading ? (
                <p className="text-xs text-text-muted">Loading ledger…</p>
              ) : mess ? (
                <div className="rounded-xl border border-border bg-bg-elevated/40 p-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-text-primary">{mess.month}</p>
                      <p className="text-[11px] text-text-muted mt-0.5">
                        {mess.totalServed} meals billed
                        {mess.cutoffTime ? ` · cutoff ${mess.cutoffTime}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-text-primary">
                        ₹{mess.totalAmount.toLocaleString("en-IN")}
                      </p>
                      <span className="text-[10px] font-semibold text-indigo-600">Open Cycle</span>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-text-muted">No mess meals billed yet this month.</p>
              )}
            </div>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2.5">
              <p className="text-xs font-semibold text-indigo-950">
                Planning Home Leave ≥{rebateDays ?? "N"} Consecutive Days?
              </p>
              <p className="text-[11px] text-indigo-800">
                Submit a schema-validated Mess Rebate linked to your Home Pass to
                auto-deduct daily mess charges.
              </p>
              <Button
                variant="primary"
                size="sm"
                disabled={!canRebate}
                onClick={() => setOpenForm(openForm === "mess_rebate" ? "outing_pass" : "mess_rebate")}
                className="w-full"
              >
                <span className="inline-flex items-center gap-1.5">
                  <UtensilsCrossed className="h-4 w-4" />
                  Apply for Mess Rebate
                </span>
              </Button>
              {!canRebate && (
                <p className="text-[11px] text-text-muted">
                  Mess rebate form is not registered in the catalog yet.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-bg-surface p-6 text-sm text-text-secondary">
          Hostel &amp; mess modules are available to residential students only
          (catalog visibility rule — day scholar persona).
        </div>
      )}

      <SchemaFormDrawer
        formKey={openForm ?? "outing_pass"}
        open={openForm !== null}
        onClose={() => setOpenForm(null)}
        state={state}
        onSubmitted={(key) => {
          console.info(`Submitted ${key}. Track it under Requests.`);
        }}
      />
    </div>
  );
}
