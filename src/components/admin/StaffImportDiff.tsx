"use client";

/**
 * StaffImportDiff — presentational before/after diff for staff-import rows.
 *
 * Renders the ADVISORY field-level comparison that /api/admin/imports/staff/validate
 * emits for rows whose emp_code matches an existing employee. Reuses the same
 * Field / Current / New table pattern as AcademicConfigImporter's diff block —
 * no new diff engine, no competing contract.
 *
 * Boundary rules (enforced by the route, surfaced here faithfully):
 *   - A diff is DISPLAY ONLY. It never authorizes an update: the commit route
 *     never edits an existing employee's identity fields, and a conflict
 *     (different name/email) stays a hard ERROR regardless of the diff.
 *   - `comparison` is present only when the emp_code matched an existing user;
 *     an empty array means "unchanged". New employees have no comparison.
 *   - Only non-sensitive fields (name, email, role) are ever compared.
 */

export interface StaffFieldComparison {
  field: string;
  from: string;
  to: string;
}

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v === "" ? "(empty)" : v;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export interface StaffImportDiffProps {
  /** Field-level comparison vs the existing employee record. */
  comparison: StaffFieldComparison[];
  /** True when the row's emp_code matched an existing employee. */
  existingMatch: boolean;
  /** Row validation status — a conflict ERROR is shown even when a diff exists. */
  status?: "VALID" | "WARNING" | "ERROR";
}

export function StaffImportDiff({ comparison, existingMatch, status }: StaffImportDiffProps) {
  if (!existingMatch) return null;

  const unchanged = comparison.length === 0;

  return (
    <div className="mt-1.5 rounded border border-zinc-800 bg-zinc-950/40 p-2" data-testid="staff-import-diff">
      <div className="mb-1 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-zinc-500">
        <span>Existing employee</span>
        {status === "ERROR" && (
          <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-400">
            conflict — commit blocked
          </span>
        )}
        {status !== "ERROR" && unchanged && (
          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-400">unchanged</span>
        )}
        {status !== "ERROR" && !unchanged && (
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-400">
            {comparison.length} field{comparison.length === 1 ? "" : "s"} differ{comparison.length === 1 ? "s" : ""}
          </span>
        )}
      </div>

      {unchanged ? (
        <p className="text-xs text-zinc-500">
          Matches the existing record — no field changes (re-import will be skipped).
        </p>
      ) : (
        <table className="w-full text-left text-xs" data-testid="staff-import-diff-table">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-zinc-500">
              <th className="py-1 pr-2 font-semibold">Field</th>
              <th className="py-1 pr-2 font-semibold">Current</th>
              <th className="py-1 font-semibold">Proposed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {comparison.map((d) => (
              <tr key={d.field} data-testid="staff-import-diff-row">
                <td className="py-1 pr-2 font-mono text-[11px] text-zinc-400">{d.field}</td>
                <td
                  className="max-w-[200px] break-words py-1 pr-2 text-zinc-500 line-through"
                  data-testid="staff-import-diff-from"
                >
                  {formatValue(d.from)}
                </td>
                <td className="max-w-[200px] break-words py-1 text-zinc-200" data-testid="staff-import-diff-to">
                  {formatValue(d.to)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="mt-1 text-[10px] italic text-zinc-600">
        Advisory only — importing never edits an existing employee&rsquo;s record.
      </p>
    </div>
  );
}
