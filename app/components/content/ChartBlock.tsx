"use client";

import { useMemo } from "react";
import { useTheme } from "next-themes";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { parseChartBlock } from "./chart-schema";

const DEFAULT_COLORS = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
];

type ChartBlockProps = {
  readonly raw: string;
};

export function ChartBlock({ raw }: ChartBlockProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const parsed = useMemo(() => parseChartBlock(raw), [raw]);

  if (!parsed.ok) {
    return (
      <div className="my-5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300 mb-1.5">
          Chart block fallback
        </p>
        <p className="text-xs text-amber-700 dark:text-amber-200/90 mb-3">{parsed.error}</p>
        <pre className="overflow-x-auto rounded-lg bg-slate-900 text-slate-100 p-3 text-xs font-mono leading-5">
          <code>{raw.trim()}</code>
        </pre>
      </div>
    );
  }

  const spec = parsed.data;
  const gridColor = isDark ? "#1e293b" : "#e2e8f0";
  const axisColor = isDark ? "#94a3b8" : "#475569";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    borderColor: isDark ? "#334155" : "#cbd5e1",
    color: isDark ? "#f1f5f9" : "#0f172a",
    borderRadius: "0.5rem",
    fontSize: "12px",
  };

  return (
    <figure className="my-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-4 sm:p-5">
      <figcaption className="mb-4">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{spec.title}</p>
        {spec.subtitle ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{spec.subtitle}</p>
        ) : null}
      </figcaption>

      <div className="w-full h-72 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {spec.type === "bar" ? (
            <BarChart data={spec.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis dataKey={spec.xKey} stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
              <YAxis
                stroke={axisColor}
                tick={{ fill: axisColor, fontSize: 12 }}
                label={
                  spec.yLabel
                    ? {
                        value: spec.yLabel,
                        angle: -90,
                        position: "insideLeft",
                        fill: axisColor,
                        fontSize: 11,
                      }
                    : undefined
                }
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              {spec.series.map((s, idx) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                  radius={[4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          ) : spec.type === "line" ? (
            <LineChart data={spec.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis dataKey={spec.xKey} stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
              <YAxis
                stroke={axisColor}
                tick={{ fill: axisColor, fontSize: 12 }}
                label={
                  spec.yLabel
                    ? {
                        value: spec.yLabel,
                        angle: -90,
                        position: "insideLeft",
                        fill: axisColor,
                        fontSize: 11,
                      }
                    : undefined
                }
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              {spec.series.map((s, idx) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              ))}
            </LineChart>
          ) : spec.type === "area" ? (
            <AreaChart data={spec.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis dataKey={spec.xKey} stroke={axisColor} tick={{ fill: axisColor, fontSize: 12 }} />
              <YAxis
                stroke={axisColor}
                tick={{ fill: axisColor, fontSize: 12 }}
                label={
                  spec.yLabel
                    ? {
                        value: spec.yLabel,
                        angle: -90,
                        position: "insideLeft",
                        fill: axisColor,
                        fontSize: 11,
                      }
                    : undefined
                }
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              {spec.series.map((s, idx) => {
                const color = s.color ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
                return (
                  <Area
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    name={s.label}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.2}
                    strokeWidth={2}
                  />
                );
              })}
            </AreaChart>
          ) : (
            <PieChart>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Pie
                data={spec.data}
                dataKey={spec.series[0]?.key ?? "value"}
                nameKey={spec.xKey}
                cx="50%"
                cy="50%"
                outerRadius={92}
                label={{ fill: axisColor, fontSize: 12 }}
              >
                {spec.data.map((entry, idx) => (
                  <Cell
                    key={`cell-${String(entry[spec.xKey] ?? idx)}`}
                    fill={DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                  />
                ))}
              </Pie>
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
