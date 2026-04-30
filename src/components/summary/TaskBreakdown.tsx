import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDuration } from "../../lib/formatters";
import type { AggregationMode, TaskTotals } from "../../types/summary";

const COLORS = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#f97316",
  "#84cc16",
];

type Props = {
  byTask: TaskTotals[];
  mode: AggregationMode;
};

function valueFor(t: TaskTotals, mode: AggregationMode): number {
  switch (mode) {
    case "raw_sum":
      return t.total_seconds;
    case "wall_clock_unique":
      return t.wall_clock_seconds;
    case "equal_split":
      return t.equal_split_seconds;
  }
}

export default function TaskBreakdown({ byTask, mode }: Props) {
  const { t } = useTranslation("summary");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const ranked = [...byTask]
    .map((task, idx) => ({
      ...task,
      value: valueFor(task, mode),
      color: COLORS[idx % COLORS.length],
    }))
    .filter((task) => task.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  const copy = async (taskId: string, value: number) => {
    const text = formatDuration(value);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(taskId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === taskId ? null : prev));
      }, 1500);
    } catch (err) {
      console.error("clipboard write failed", err);
    }
  };

  if (ranked.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">
        {t("empty.task")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold text-slate-700">
        {t("by_task.title")}
      </h3>
      <div className="rounded-lg border border-slate-200 bg-white p-2">
        <ResponsiveContainer width="100%" height={Math.max(120, ranked.length * 26)}>
          <BarChart
            data={ranked}
            layout="vertical"
            margin={{ top: 4, right: 12, bottom: 4, left: 4 }}
          >
            <XAxis
              type="number"
              hide
              domain={[0, "dataMax"]}
            />
            <YAxis
              type="category"
              dataKey="task_name"
              width={100}
              tick={{ fontSize: 10 }}
              interval={0}
            />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              formatter={(value: number) => [formatDuration(value), ""]}
              labelFormatter={(label) => label as string}
              contentStyle={{ fontSize: 11 }}
            />
            <Bar dataKey="value" radius={[0, 4, 4, 0]}>
              {ranked.map((task) => (
                <Cell key={task.task_id} fill={task.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex flex-col divide-y divide-slate-100 rounded-md border border-slate-200 bg-white">
        {ranked.map((task) => {
          const isCopied = copiedId === task.task_id;
          return (
            <li key={task.task_id}>
              <button
                type="button"
                onClick={() => void copy(task.task_id, task.value)}
                title={t("by_task.copy_hint")}
                className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-[11px] transition-colors hover:bg-slate-50"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: task.color }}
                  />
                  <span className="truncate text-slate-800">{task.task_name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="font-mono tabular-nums text-slate-600">
                    {formatDuration(task.value)}
                  </span>
                  {isCopied ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600">
                      <Check className="h-3 w-3" />
                      {t("by_task.copied")}
                    </span>
                  ) : (
                    <Copy className="h-3 w-3 text-slate-300" />
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
