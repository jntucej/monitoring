"use client";

/**
 * CampusMap — the reference's static campus wayfinding board (live version).
 *
 * Every node on the map comes from the catalog's facilities layer (GATE +
 * HOSTEL_BLOCK categories, their real config JSONB: curfew, grace minutes,
 * gender restriction, roaming cutoff, digital-pass requirement). Nothing is
 * hand-drawn: if the DB has no blocks/gates, the map degrades to an empty
 * state instead of showing invented buildings.
 *
 * The student's own block + room (student_details) is highlighted when the
 * identity says residential; the curfew / grace values shown per hostel gate
 * are the live facility config, not constants.
 */
import { useCatalog } from "@/hooks/useCatalog";
import { useStudentState } from "@/hooks/useStudentState";
import { Map as MapIcon, Building2, DoorOpen, Clock, ShieldCheck } from "lucide-react";

function str(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

export function CampusMap() {
  const { catalog, loading } = useCatalog();
  const { state } = useStudentState();

  if (loading) {
    return (
      <div className="flex min-h-48 items-center justify-center p-4 text-sm text-text-secondary">
        Loading campus map…
      </div>
    );
  }

  const facilities = catalog?.facilities ?? [];
  const gates = facilities.filter((f) => f.category === "GATE" && f.code !== "UNKNOWN");
  const blocks = facilities.filter((f) => f.category === "HOSTEL_BLOCK");

  const myBlock = state?.identity?.hostelBlock ?? null;
  const myRoom = state?.identity?.section ? `· Room ${state.identity.section}` : null;

  const empty = gates.length === 0 && blocks.length === 0;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-bold text-text-primary">
          <MapIcon className="h-4 w-4 text-indigo-500" />
          Campus Wayfinding Board
        </h2>
        <p className="text-xs text-text-muted">
          Live facility layer — gates &amp; hostel blocks as configured in the
          catalog (curfew, grace, roaming cutoff, digital-pass rules).
        </p>
      </div>

      {empty ? (
        <div className="rounded-2xl border border-dashed border-border bg-bg-elevated p-8 text-center text-sm text-text-secondary">
          No facilities configured yet. The map fills in from the catalog the
          moment gates or hostel blocks are registered.
        </div>
      ) : (
        <>
          {blocks.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-text-muted">
                Hostel Blocks
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {blocks.map((b) => {
                  const isMine = myBlock && (b.code.replace("HOSTEL_", "") === myBlock);
                  const restriction = str(b.config?.gender_restriction);
                  const roaming = str(b.config?.campus_roaming_cutoff);
                  return (
                    <div
                      key={b.code}
                      className={`flex items-start gap-3 rounded-2xl border p-4 ${
                        isMine
                          ? "border-indigo-300 bg-indigo-50/50"
                          : "border-border bg-bg-surface"
                      }`}
                    >
                      <Building2
                        className={`mt-0.5 h-5 w-5 shrink-0 ${isMine ? "text-indigo-500" : "text-text-muted"}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-text-primary">
                          {b.name}
                          {isMine && (
                            <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              Your block
                            </span>
                          )}
                        </p>
                        <p className="text-[11px] text-text-muted">{b.code}</p>
                        <div className="mt-1 flex flex-wrap gap-2 text-[10px] font-medium">
                          {restriction && (
                            <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-text-secondary">
                              {restriction} only
                            </span>
                          )}
                          {roaming && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-bg-elevated px-2 py-0.5 text-text-secondary">
                              <Clock className="h-3 w-3" />
                              Roaming cutoff {roaming}
                            </span>
                          )}
                        </div>
                        {isMine && myRoom && (
                          <p className="mt-1.5 text-[11px] font-semibold text-indigo-700">{myRoom}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-text-muted">
              Gates &amp; Entry Points
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {gates.map((g) => {
                const type = str(g.config?.type) ?? "gate";
                const curfew = str(g.config?.curfew_time);
                const grace = g.config?.pass_grace_minutes;
                const digitalPass = Boolean(g.config?.requires_digital_pass);
                const audience = str(g.config?.audience);
                return (
                  <div key={g.code} className="rounded-2xl border border-border bg-bg-surface p-4">
                    <div className="flex items-start gap-3">
                      <DoorOpen className="mt-0.5 h-5 w-5 shrink-0 text-text-muted" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-text-primary">{g.name || g.code}</p>
                        <p className="text-[10px] uppercase tracking-wide text-text-muted">
                          {type}
                          {audience ? ` · ${audience}` : ""}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-medium">
                          {curfew && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">
                              <Clock className="h-3 w-3" />
                              Curfew {curfew}
                            </span>
                          )}
                          {typeof grace === "number" && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                              {grace}m grace
                            </span>
                          )}
                          {digitalPass && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">
                              <ShieldCheck className="h-3 w-3" />
                              Digital pass
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
