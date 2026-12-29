"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { humanize } from "./format";

const AXIS_TICK = { fontSize: 11, fill: "var(--color-text-muted, #5A6472)" };
const GRID_STROKE = "var(--color-border, #C2C8D0)";
const TOOLTIP_STYLE = {
  fontSize: 12,
  borderRadius: 12,
  border: "1px solid var(--color-border, #C2C8D0)",
  background: "var(--color-surface, #FFFFFF)",
  color: "var(--color-text-primary, #111827)",
  boxShadow: "0 8px 24px rgba(16,24,40,0.10)",
};

export interface MonthlyPoint {
  month: string;
  total: number;
  present: number;
  pct: number;
}

export function AttendanceTrendChart({
  monthly,
  threshold,
}: {
  monthly: MonthlyPoint[];
  threshold?: number | null;
}) {
  const chartData = useMemo(
    () =>
      monthly.map((row) => ({
        label: row.month.slice(5) + "/" + row.month.slice(2, 4),
        pct: row.pct,
        present: row.present,
        total: row.total,
      })),
    [monthly],
  );

  if (chartData.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-text-muted">
        No monthly attendance history yet.
      </div>
    );
  }

  return (
    <div
      className="h-[200px] w-full"
      aria-label="Six-month attendance percentage trend"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={chartData}
          margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
        >
          <defs>
            <linearGradient id="student-att-fill" x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor="var(--color-action-primary, #111827)"
                stopOpacity={0.22}
              />
              <stop
                offset="100%"
                stopColor="var(--color-action-primary, #111827)"
                stopOpacity={0.02}
              />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke={GRID_STROKE}
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(value: number) => `${value}%`}
          />
          {typeof threshold === "number" && (
            <ReferenceLine
              y={threshold}
              stroke="var(--color-action-danger, #B91C1C)"
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
            />
          )}
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            labelStyle={{ color: "var(--color-text-secondary)" }}
          />
          <Area
            type="monotone"
            dataKey="pct"
            name="Attendance %"
            stroke="var(--color-action-primary, #111827)"
            strokeWidth={2.5}
            fill="url(#student-att-fill)"
            dot={{
              r: 3,
              strokeWidth: 2,
              fill: "var(--color-surface, #FFFFFF)",
            }}
            activeDot={{ r: 5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface WeekdayPoint {
  dow: number;
  label: string;
  total: number;
  present: number;
  pct: number;
}

export function WeekdayPatternChart({
  weekday,
  threshold = 75,
}: {
  weekday: WeekdayPoint[];
  threshold?: number;
}) {
  const chartData = useMemo(
    () => [...weekday].sort((a, b) => a.dow - b.dow),
    [weekday],
  );

  if (chartData.length === 0) {
    return (
      <div className="flex h-[180px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-text-muted">
        No weekday attendance pattern yet.
      </div>
    );
  }

  return (
    <div
      className="h-[180px] w-full"
      aria-label="Attendance percentage by weekday"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
        >
          <CartesianGrid
            stroke={GRID_STROKE}
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 50, 100]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(value: number) => `${value}%`}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: "var(--color-bg-elevated, #F9FAFB)" }}
          />
          <Bar
            dataKey="pct"
            name="Attendance %"
            radius={[6, 6, 0, 0]}
            maxBarSize={34}
          >
            {chartData.map((row) => (
              <Cell
                key={row.dow}
                fill={
                  row.total === 0
                    ? "var(--color-border, #C2C8D0)"
                    : row.pct >= threshold
                      ? "var(--color-action-success, #146C32)"
                      : row.pct >= threshold - 10
                        ? "var(--color-action-warning, #B45309)"
                        : "var(--color-action-danger, #B91C1C)"
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface ExamTypePoint {
  examType: string;
  averagePct: number;
  count: number;
}

export function ExamTypeChart({ byExamType }: { byExamType: ExamTypePoint[] }) {
  const chartData = useMemo(
    () =>
      byExamType.map((row) => ({
        label: humanize(row.examType),
        averagePct: row.averagePct,
        count: row.count,
      })),
    [byExamType],
  );

  if (chartData.length === 0) {
    return (
      <div className="flex h-[180px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-text-muted">
        No published marks by assessment type.
      </div>
    );
  }

  return (
    <div
      className="h-[180px] w-full"
      aria-label="Average percentage by assessment type"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={chartData}
          layout="vertical"
          margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
        >
          <CartesianGrid
            stroke={GRID_STROKE}
            strokeDasharray="3 3"
            horizontal={false}
          />
          <XAxis
            type="number"
            domain={[0, 100]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => `${value}%`}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={86}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            cursor={{ fill: "var(--color-bg-elevated, #F9FAFB)" }}
          />
          <Bar
            dataKey="averagePct"
            name="Average %"
            fill="var(--color-action-info, #1D4ED8)"
            radius={[0, 6, 6, 0]}
            maxBarSize={22}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface TermPoint {
  label: string;
  averagePct: number;
  count: number;
}

export function TermTrendChart({ terms }: { terms: TermPoint[] }) {
  const chartData = useMemo(
    () =>
      terms.map((row) => ({
        label: humanize(row.label),
        averagePct: row.averagePct,
      })),
    [terms],
  );

  if (chartData.length === 0) {
    return (
      <div className="flex h-[180px] items-center justify-center rounded-xl border border-dashed border-border text-xs text-text-muted">
        No term-wise results published yet.
      </div>
    );
  }

  return (
    <div
      className="h-[180px] w-full"
      aria-label="Average percentage across terms"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
        >
          <CartesianGrid
            stroke={GRID_STROKE}
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 50, 100]}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(value: number) => `${value}%`}
          />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Line
            type="monotone"
            dataKey="averagePct"
            name="Average %"
            stroke="var(--color-action-success, #146C32)"
            strokeWidth={2.5}
            dot={{
              r: 4,
              fill: "var(--color-surface, #FFFFFF)",
              strokeWidth: 2,
            }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
