// src/server/services/analytics/report-builder.ts
// Safe, permission-scoped report executor for the advanced analytics
// builder (3.10).
//
// Design goals (per the directive):
//   - A configurable report workspace with NO unrestricted SQL: the caller
//     picks a dataset + whitelisted fields + filters + grouping +
//     aggregation. Identifiers come from a fixed registry (never from user
//     input); all values go through $n parameters.
//   - Every dataset maps to a real table the system already uses.
//   - Grouped output is capped (limit) and date-ranged so a report can't
//     scan the whole DB unboundedly.
//
// The route layer (admin-gated) validates the spec with this module and runs
// exactly one parameterized query.

import { query } from "@/lib/postgres";

export type AggType = "count" | "sum" | "avg" | "min" | "max" | "distinct";

export interface ReportMetric {
  field: string;
  agg: AggType;
  label?: string;
}

export type FilterOp =
  | "eq" | "neq" | "contains" | "starts_with"
  | "gt" | "lt" | "between"
  | "in" | "empty" | "not_empty";

export interface ReportFilter {
  field: string;
  op: FilterOp;
  value?: unknown;
  value2?: unknown;
}

/** groupBy entry: a plain field, or "date:<field>:<day|week|month|year>". */
export interface ReportSpec {
  dataset: string;
  metrics: ReportMetric[];
  groupBy?: string[];
  filters?: ReportFilter[];
  /** Days to look back over the dataset's primary date field. Default 30, cap 366. */
  rangeDays?: number;
  /** Max groups returned. Cap 500. */
  limit?: number;
}

export interface DatasetField {
  label: string;
  kind: "text" | "number" | "date" | "boolean" | "uuid";
}

export interface DatasetDef {
  label: string;
  table: string;
  /** Extra WHERE clause baked into the dataset (e.g. role filter). */
  baseWhere?: string;
  /** The field the default date range applies to. */
  dateField: string;
  fields: Record<string, DatasetField>;
}

const T = (label: string): DatasetField => ({ label, kind: "text" });
const N = (label: string): DatasetField => ({ label, kind: "number" });
const D = (label: string): DatasetField => ({ label, kind: "date" });
const B = (label: string): DatasetField => ({ label, kind: "boolean" });
const U = (label: string): DatasetField => ({ label, kind: "uuid" });

/** The whitelisted dataset registry. Every table is one the system already
 *  reads elsewhere; no dataset exposes raw SQL or a table the user names. */
export const DATASETS: Record<string, DatasetDef> = {
  students: {
    label: "Students",
    table: "public.users",
    baseWhere: "role = 'student'",
    dateField: "created_at",
    fields: {
      status: T("Status"), department_id: T("Department"), email: T("Email"),
      unique_id: T("Roll / unique id"), name: T("Name"), created_at: D("Created"),
    },
  },
  faculty: {
    label: "Faculty",
    table: "public.users",
    baseWhere: "role = 'faculty'",
    dateField: "created_at",
    fields: {
      status: T("Status"), department_id: T("Department"), email: T("Email"),
      unique_id: T("Employee id"), name: T("Name"), created_at: D("Created"),
    },
  },
  gate_events: {
    label: "Gate events",
    table: "public.movement_logs",
    dateField: "timestamp",
    fields: {
      direction: T("Direction"), reason: T("Reason"), location_name: T("Gate"),
      is_manual: B("Manual entry"), is_correction: B("Correction"),
      operator_name: T("Operator"), user_id: U("Person"), timestamp: D("Time"),
    },
  },
  attendance_daily: {
    label: "Class attendance",
    table: "public.attendance_daily",
    dateField: "date",
    fields: {
      date: D("Date"), enrolled: N("Enrolled"), present: N("Present"),
      absent: N("Absent"), late: N("Late"), excused: N("Excused"),
      class_id: U("Class"),
    },
  },
  leave: {
    label: "Leave requests",
    table: "public.leave_requests",
    dateField: "from_ts",
    fields: {
      status: T("Status"), reason: T("Reason"), hostel_block: T("Hostel block"),
      from_ts: D("From"), to_ts: D("To"), created_at: D("Created"),
      student_id: U("Student"),
    },
  },
  alerts: {
    label: "Alerts",
    table: "public.alerts",
    dateField: "timestamp",
    fields: {
      severity: T("Severity"), status: T("Status"), title: T("Title"),
      resolved: B("Resolved"), escalation_level: N("Escalation level"),
      location_id: U("Gate"), user_unique_id: T("Person"), timestamp: D("Raised"),
    },
  },
  exceptions: {
    label: "Gate exceptions",
    table: "public.location_exceptions",
    dateField: "created_at",
    fields: {
      event_type: T("Event type"), status: T("Status"), severity: T("Severity"),
      root_cause: T("Root cause"), assigned_to: U("Assignee"),
      resolved_by: U("Resolved by"), created_at: D("Created"),
    },
  },
  jobs: {
    label: "Job runs",
    table: "public.job_runs",
    dateField: "start_time",
    fields: {
      job_id: T("Job"), status: T("Status"), error_message: T("Error"),
      records_affected: N("Records affected"), start_time: D("Started"),
      end_time: D("Ended"),
    },
  },
  complaints: {
    label: "Complaints",
    table: "public.complaints",
    dateField: "created_at",
    fields: {
      status: T("Status"), priority: T("Priority"), title: T("Title"),
      category_code: T("Category"), girls_cell: B("Girls cell"),
      is_anonymous: B("Anonymous"), created_at: D("Created"),
    },
  },
  support: {
    label: "Support tickets",
    table: "public.support_tickets",
    dateField: "created_at",
    fields: {
      status: T("Status"), priority: T("Priority"), category: T("Category"),
      subject: T("Subject"), user_role: T("Requester role"),
      created_at: D("Created"), updated_at: D("Updated"),
    },
  },
  events: {
    label: "Campus events",
    table: "public.campus_events",
    dateField: "starts_at",
    fields: {
      title: T("Title"), category: T("Category"), location: T("Location"),
      is_public: B("Public"), is_published: B("Published"),
      capacity: N("Capacity"), starts_at: D("Starts"), ends_at: D("Ends"),
    },
  },
  classes: {
    label: "Classes",
    table: "public.classes",
    dateField: "created_at",
    fields: {
      department_id: T("Department"), section: T("Section"), name: T("Class name"),
      room_number: T("Room"), capacity: N("Capacity"), is_active: B("Active"),
      year: N("Year"), created_at: D("Created"),
    },
  },
};

const AGGS = new Set(["count", "sum", "avg", "min", "max", "distinct"]);
const DATE_BUCKETS = new Set(["day", "week", "month", "year"]);
const NUMERIC_AGGS = new Set(["sum", "avg", "min", "max"]);

export interface ReportResult {
  rows: Record<string, unknown>[];
  rowCount: number;
  dataset: string;
  table: string;
  executedAt: string;
  /** Human-readable echo of the executed spec (for audit / re-runs). */
  spec: ReportSpec;
}

export class ReportSpecError extends Error {
  constructor(
    public readonly code: "UNKNOWN_DATASET" | "UNKNOWN_FIELD" | "BAD_AGG" | "BAD_BUCKET" | "NO_METRICS",
    message: string,
  ) {
    super(message);
  }
}

/** Build and run one parameterized, grouped aggregate query.
 *  Returns at most `limit` groups. Throws ReportSpecError on any
 *  out-of-whitelist reference so a caller can't reach arbitrary
 *  columns/tables. */
export async function executeReport(spec: ReportSpec): Promise<ReportResult> {
  const ds = DATASETS[spec.dataset];
  if (!ds) throw new ReportSpecError("UNKNOWN_DATASET", `Unknown dataset '${spec.dataset}'`);

  const metrics = spec.metrics ?? [];
  if (metrics.length === 0) throw new ReportSpecError("NO_METRICS", "At least one metric is required");
  for (const m of metrics) {
    if (!ds.fields[m.field]) throw new ReportSpecError("UNKNOWN_FIELD", `Field '${m.field}' is not available on '${ds.label}'`);
    const agg = m.agg ?? "count";
    if (!AGGS.has(agg)) throw new ReportSpecError("BAD_AGG", `Unknown aggregation '${agg}'`);
    if (NUMERIC_AGGS.has(agg) && ds.fields[m.field].kind !== "number") {
      throw new ReportSpecError("BAD_AGG", `${agg}() requires a numeric field; '${m.field}' is ${ds.fields[m.field].kind}`);
    }
  }

  const groupBy = (spec.groupBy ?? []).slice(0, 4);
  const rangeDays = Math.min(Math.max(spec.rangeDays ?? 30, 1), 366);
  const limit = Math.min(Math.max(spec.limit ?? 100, 1), 500);

  const params: unknown[] = [];
  const where: string[] = [];
  if (ds.baseWhere) where.push(ds.baseWhere);

  // Default date-range window over the dataset's primary date field.
  params.push(rangeDays);
  where.push(`${ds.dateField} >= NOW() - ($${params.length} || ' days')::interval`);

  for (const f of spec.filters ?? []) {
    const fieldDef = ds.fields[f.field];
    if (!fieldDef) throw new ReportSpecError("UNKNOWN_FIELD", `Filter field '${f.field}' is not available on '${ds.label}'`);
    const ph = () => {
      params.push(f.value);
      return `$${params.length}`;
    };
    switch (f.op) {
      case "eq": where.push(`${f.field} = ${ph()}`); break;
      case "neq": where.push(`${f.field} IS DISTINCT FROM ${ph()}`); break;
      case "contains": {
        params.push(`%${String(f.value ?? "")}%`);
        where.push(`${f.field}::text ILIKE $${params.length}`);
        break;
      }
      case "starts_with": {
        params.push(`${String(f.value ?? "")}%`);
        where.push(`${f.field}::text LIKE $${params.length}`);
        break;
      }
      case "gt": where.push(`${f.field} > ${ph()}`); break;
      case "lt": where.push(`${f.field} < ${ph()}`); break;
      case "between": {
        const p1 = ph();
        params.push(f.value2);
        where.push(`${f.field} BETWEEN ${p1} AND $${params.length}`);
        break;
      }
      case "in": {
        const vals = Array.isArray(f.value)
          ? f.value.map(String)
          : String(f.value ?? "").split(",").filter(Boolean);
        if (vals.length === 0) {
          where.push("1 = 0");
        } else {
          const phs = vals.map((v) => {
            params.push(v);
            return `$${params.length}`;
          });
          where.push(`${f.field} IN (${phs.join(", ")})`);
        }
        break;
      }
      case "empty": where.push(`${f.field} IS NULL OR ${f.field} = ''`); break;
      case "not_empty": where.push(`${f.field} IS NOT NULL AND ${f.field} <> ''`); break;
      default: throw new ReportSpecError("UNKNOWN_FIELD", `Unknown filter op '${f.op}'`);
    }
  }

  // Group-by: plain fields or date buckets.
  const groupExprs: string[] = [];
  for (const g of groupBy) {
    if (g.startsWith("date:")) {
      const parts = g.split(":");
      const field = parts[1];
      const bucket = parts[2] ?? "day";
      const fieldDef = ds.fields[field];
      if (!fieldDef) throw new ReportSpecError("UNKNOWN_FIELD", `Group field '${field}' is not available on '${ds.label}'`);
      if (fieldDef.kind !== "date") throw new ReportSpecError("BAD_BUCKET", `Cannot date-bucket '${field}' (not a date field)`);
      if (!DATE_BUCKETS.has(bucket)) throw new ReportSpecError("BAD_BUCKET", `Unknown date bucket '${bucket}'`);
      groupExprs.push(`date_trunc('${bucket}', ${field})::text AS ${safeIdent(`g_${field}`)}`);
    } else {
      if (!ds.fields[g]) throw new ReportSpecError("UNKNOWN_FIELD", `Group field '${g}' is not available on '${ds.label}'`);
      groupExprs.push(`${g} AS ${safeIdent(`g_${g}`)}`);
    }
  }

  // Metric expressions (aliased m_<i>).
  const metricExprs = metrics.map((m, i) => {
    const agg = m.agg ?? "count";
    const alias = `m${i}`;
    switch (agg) {
      case "sum": return `SUM(${m.field})::float8 AS ${alias}`;
      case "avg": return `AVG(${m.field})::float8 AS ${alias}`;
      case "min": return `${m.field} AS ${alias}`;
      case "max": return `${m.field} AS ${alias}`;
      case "distinct": return `COUNT(DISTINCT ${m.field})::int AS ${alias}`;
      case "count":
      default: return `COUNT(*)::int AS ${alias}`;
    }
  });

  const selectCols = [...groupExprs, ...metricExprs];
  const sql = `SELECT ${selectCols.join(", ")}
     FROM ${ds.table}
    WHERE ${where.join(" AND ")}
    ${groupExprs.length ? `GROUP BY ${groupExprs.map((_, i) => i + 1).join(", ")}` : ""}
    ${groupExprs.length ? `ORDER BY 1 DESC` : ""}
    LIMIT $${params.length + 1}`;
  params.push(limit);

  const { rows } = await query<Record<string, unknown>>(sql, params);
  return {
    rows,
    rowCount: rows.length,
    dataset: spec.dataset,
    table: ds.table,
    executedAt: new Date().toISOString(),
    spec,
  };
}

/** Map a result row back to labelled series for the chart/table UI. */
export function shapeResult(result: ReportResult, spec: ReportSpec): {
  xKey: string;
  series: Array<{ key: string; label: string; color?: string }>;
  data: Array<Record<string, unknown>>;
} {
  const groupBy = (spec.groupBy ?? []).slice(0, 4);
  const xKey = groupBy.length > 0
    ? `g_${groupBy[0].startsWith("date:") ? groupBy[0].split(":")[1] : groupBy[0]}`
    : "group";
  if (groupBy.length === 0) {
    // Single aggregate row: expose a constant x label.
    return {
      xKey: "label",
      series: spec.metrics.map((m, i) => ({ key: `m${i}`, label: m.label ?? `${m.agg ?? "count"}(${m.field})` })),
      data: [{ label: "Total", ...(result.rows[0] ?? {}) }],
    };
  }
  return {
    xKey,
    series: spec.metrics.map((m, i) => ({ key: `m${i}`, label: m.label ?? `${m.agg ?? "count"}(${m.field})` })),
    data: result.rows,
  };
}

function safeIdent(s: string): string {
  // Group aliases are internal; sanitize to [a-z0-9_].
  return s.toLowerCase().replace(/[^a-z0-9_]/g, "_");
}
