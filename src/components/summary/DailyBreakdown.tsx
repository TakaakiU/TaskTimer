import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDayLabel, formatDuration } from "../../lib/formatters";
import type { AggregationMode, DailyTotals } from "../../types/summary";
import EntryEditRow from "./EntryEditRow";

type Props = {
  byDate: DailyTotals[];
  mode: AggregationMode;
  taskNameFor: (taskId: string) => string;
  runningEntryIds: Set<string>;
  pendingEntryId?: string | null;
  onSaveEntry: (id: string, durationSeconds: number, note: string) => void;
  onDeleteEntry: (id: string) => void;
};

function valueFor(d: DailyTotals, mode: AggregationMode): number {
  switch (mode) {
    case "raw_sum":
      return d.total_seconds;
    case "wall_clock_unique":
      return d.wall_clock_seconds;
    case "equal_split":
      return d.equal_split_seconds;
  }
}

export default function DailyBreakdown({
  byDate,
  mode,
  taskNameFor,
  runningEntryIds,
  pendingEntryId,
  onSaveEntry,
  onDeleteEntry,
}: Props) {
  const { t } = useTranslation("summary");

  if (byDate.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">
        {t("empty.day")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold text-slate-700">
        {t("by_date.title")}
      </h3>
      <div className="flex flex-col gap-1.5">
        {byDate.map((day) => (
          <DailyRow
            key={day.date}
            day={day}
            displayValue={valueFor(day, mode)}
            taskNameFor={taskNameFor}
            runningEntryIds={runningEntryIds}
            pendingEntryId={pendingEntryId}
            onSaveEntry={onSaveEntry}
            onDeleteEntry={onDeleteEntry}
          />
        ))}
      </div>
    </div>
  );
}

type RowProps = {
  day: DailyTotals;
  displayValue: number;
  taskNameFor: (taskId: string) => string;
  runningEntryIds: Set<string>;
  pendingEntryId?: string | null;
  onSaveEntry: (id: string, durationSeconds: number, note: string) => void;
  onDeleteEntry: (id: string) => void;
};

function DailyRow({
  day,
  displayValue,
  taskNameFor,
  runningEntryIds,
  pendingEntryId,
  onSaveEntry,
  onDeleteEntry,
}: RowProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-[11px]"
      >
        <span className="flex items-center gap-1">
          {open ? (
            <ChevronDown className="h-3 w-3 text-slate-400" />
          ) : (
            <ChevronRight className="h-3 w-3 text-slate-400" />
          )}
          <span className="font-medium text-slate-800">
            {formatDayLabel(day.date)}
          </span>
          <span className="text-[10px] text-slate-500">
            ({day.entries.length})
          </span>
        </span>
        <span className="font-mono tabular-nums text-slate-700">
          {formatDuration(displayValue)}
        </span>
      </button>
      {open && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {day.entries.map((entry) => (
            <li key={entry.id}>
              <EntryEditRow
                entry={entry}
                taskName={taskNameFor(entry.task_id)}
                isRunning={runningEntryIds.has(entry.id)}
                pending={pendingEntryId === entry.id}
                onSave={onSaveEntry}
                onDelete={onDeleteEntry}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
