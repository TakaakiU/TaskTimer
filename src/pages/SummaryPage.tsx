import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import DailyBreakdown from "../components/summary/DailyBreakdown";
import ModeSelector from "../components/summary/ModeSelector";
import PeriodSelector from "../components/summary/PeriodSelector";
import TaskBreakdown from "../components/summary/TaskBreakdown";
import TotalsCard from "../components/summary/TotalsCard";
import { useTasks } from "../hooks/useTasks";
import {
  useDeleteEntry,
  useSummary,
  useUpdateEntry,
} from "../hooks/useSummary";
import { rangeFor, type RangePreset } from "../lib/dateRange";
import { useSettingsStore } from "../stores/settingsStore";
import { useTimerStore } from "../stores/timerStore";
import type { AggregationMode } from "../types/summary";

function asMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function SummaryPage() {
  const { t } = useTranslation(["summary", "common", "errors"]);
  const [preset, setPreset] = useState<RangePreset>("today");
  const mode = useSettingsStore((s) => s.settings.aggregation_mode);
  const setSetting = useSettingsStore((s) => s.set);
  const handleModeChange = (next: AggregationMode) => {
    void setSetting("aggregation_mode", next);
  };

  const range = useMemo(() => rangeFor(preset), [preset]);

  const { data: summary, isLoading, error } = useSummary(range);
  const { data: activeTasks = [] } = useTasks("active");
  const { data: completedTasks = [] } = useTasks("completed");
  const updateMut = useUpdateEntry();
  const deleteMut = useDeleteEntry();
  const runningEntryIds = useTimerStore(
    (s) => new Set(s.runningEntries.map((e) => e.id)),
  );

  const taskNameFor = (taskId: string): string => {
    const all = [...activeTasks, ...completedTasks];
    return all.find((task) => task.id === taskId)?.name ?? "—";
  };

  const handleSaveEntry = (
    id: string,
    durationSeconds: number,
    note: string,
  ) => {
    updateMut.mutate({ id, duration_seconds: durationSeconds, note });
  };

  const handleDeleteEntry = (id: string) => {
    deleteMut.mutate(id);
  };

  const pendingEntryId =
    (updateMut.isPending && (updateMut.variables?.id ?? null)) ||
    (deleteMut.isPending && (deleteMut.variables ?? null)) ||
    null;

  const translateError = (raw: string): string =>
    t(raw, { ns: "errors", defaultValue: t("errors:unknown") });

  return (
    <section className="flex flex-col gap-3">
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{t("summary:title")}</h2>
          <PeriodSelector value={preset} onChange={setPreset} />
        </div>
        <p className="text-[10px] text-slate-500">
          {t("summary:range_label", {
            from: range.date_from,
            to: range.date_to,
          })}
        </p>
        <ModeSelector value={mode} onChange={handleModeChange} />
      </header>

      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-700">
          {translateError(asMessage(error))}
        </p>
      )}

      {isLoading || !summary ? (
        <p className="text-xs text-slate-500">{t("common:state.loading")}</p>
      ) : summary.by_task.length === 0 ? (
        <p className="rounded-md border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
          {t("summary:empty.period")}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <TotalsCard summary={summary} mode={mode} />
          <TaskBreakdown byTask={summary.by_task} mode={mode} />
          <DailyBreakdown
            byDate={summary.by_date}
            mode={mode}
            taskNameFor={taskNameFor}
            runningEntryIds={runningEntryIds}
            pendingEntryId={pendingEntryId}
            onSaveEntry={handleSaveEntry}
            onDeleteEntry={handleDeleteEntry}
          />
        </div>
      )}
    </section>
  );
}
