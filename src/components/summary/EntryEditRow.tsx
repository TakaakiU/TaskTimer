import { Check, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDuration, formatTimeLocal } from "../../lib/formatters";
import DurationInput from "../common/DurationInput";
import type { TimeEntry } from "../../types/timeEntry";

type Props = {
  entry: TimeEntry;
  taskName: string;
  isRunning?: boolean;
  pending?: boolean;
  onSave: (id: string, durationSeconds: number, note: string) => void;
  onDelete: (id: string) => void;
};

export default function EntryEditRow({
  entry,
  taskName,
  isRunning,
  pending,
  onSave,
  onDelete,
}: Props) {
  const { t } = useTranslation(["common", "summary"]);
  const [editing, setEditing] = useState(false);
  const [duration, setDuration] = useState(entry.duration_seconds ?? 0);
  const [note, setNote] = useState(entry.note);

  const time = formatTimeLocal(entry.started_at);

  if (isRunning) {
    return (
      <div className="flex items-start gap-2 px-2 py-1.5 text-[11px]">
        <span className="font-mono tabular-nums text-slate-500">{time}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-slate-800">{taskName}</p>
          <p className="text-[10px] text-emerald-600">
            {t("summary:entry.running")}
          </p>
        </div>
      </div>
    );
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-2 px-2 py-1.5 text-[11px]">
        <span className="font-mono tabular-nums text-slate-500">{time}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-slate-800">{taskName}</p>
          {entry.note && (
            <p className="truncate text-[10px] text-slate-500">{entry.note}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setDuration(entry.duration_seconds ?? 0);
            setNote(entry.note);
            setEditing(true);
          }}
          className="font-mono tabular-nums text-slate-700 hover:underline"
        >
          {formatDuration(entry.duration_seconds ?? 0)}
        </button>
      </div>
    );
  }

  const handleSave = () => {
    onSave(entry.id, duration, note);
    setEditing(false);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) handleSave();
      }}
      className="flex flex-col gap-2 bg-slate-50 px-2 py-2 text-[11px]"
    >
      <div className="flex items-center gap-2">
        <span className="font-mono tabular-nums text-slate-500">{time}</span>
        <span className="min-w-0 flex-1 truncate text-slate-800">
          {taskName}
        </span>
      </div>
      <DurationInput
        totalSeconds={duration}
        onChange={setDuration}
        ariaLabel={t("summary:entry.duration_label")}
      />
      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t("summary:entry.note_placeholder")}
        maxLength={500}
        className="w-full rounded-md border border-slate-300 px-2 py-1 text-xs focus:border-slate-900 focus:outline-none"
      />
      <div className="flex items-center justify-end gap-1">
        <button
          type="button"
          onClick={() => onDelete(entry.id)}
          disabled={pending}
          aria-label={t("common:button.delete")}
          className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={pending}
          aria-label={t("common:button.cancel")}
          className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <button
          type="submit"
          disabled={pending}
          aria-label={t("common:button.save")}
          className="rounded bg-slate-900 p-1 text-white hover:bg-slate-800 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
      </div>
    </form>
  );
}
