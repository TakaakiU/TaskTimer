import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatDuration } from "../../lib/formatters";
import DurationInput from "../common/DurationInput";

type Props = {
  taskName: string;
  rawSeconds: number;
  pending?: boolean;
  errorMessage?: string | null;
  switchingToTaskName?: string;
  onConfirm: (adjustmentSeconds: number) => void;
  onCancel: () => void;
};

const QUICK_DELTAS_MIN = [-15, -5, -1, 1, 5, 15];

export default function AdjustDialog({
  taskName,
  rawSeconds,
  pending,
  errorMessage,
  switchingToTaskName,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useTranslation(["common", "timer"]);
  const [finalSeconds, setFinalSeconds] = useState<number>(() =>
    Math.max(0, rawSeconds),
  );

  const adjustment = useMemo(
    () => finalSeconds - rawSeconds,
    [finalSeconds, rawSeconds],
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl">
        <h3 className="mb-1 text-sm font-semibold">
          {switchingToTaskName
            ? t("timer:adjust.title_switch")
            : t("timer:adjust.title_stop")}
        </h3>
        <p className="mb-3 text-xs text-slate-600">
          {switchingToTaskName
            ? t("timer:adjust.message_switch", {
                from: taskName,
                to: switchingToTaskName,
              })
            : t("timer:adjust.message_stop", { name: taskName })}
        </p>

        <div className="mb-3 flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-xs">
          <span className="text-slate-500">
            {t("timer:adjust.measured")}
          </span>
          <span className="font-mono text-sm tabular-nums text-slate-700">
            {formatDuration(rawSeconds)}
          </span>
        </div>

        <div className="mb-2 text-xs font-medium text-slate-700">
          {t("timer:adjust.final_label")}
        </div>
        <div className="mb-2 flex items-center justify-between">
          <DurationInput
            totalSeconds={finalSeconds}
            onChange={setFinalSeconds}
            ariaLabel={t("timer:adjust.final_label")}
          />
          <span className="font-mono text-xs tabular-nums text-slate-500">
            {formatDuration(finalSeconds)}
          </span>
        </div>

        <div className="mb-3 flex flex-wrap gap-1">
          {QUICK_DELTAS_MIN.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() =>
                setFinalSeconds((prev) => Math.max(0, prev + m * 60))
              }
              className="rounded-md border border-slate-300 px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100"
            >
              {m > 0 ? `+${m}` : m}m
            </button>
          ))}
          <button
            type="button"
            onClick={() => setFinalSeconds(rawSeconds)}
            className="ml-auto rounded-md px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
          >
            {t("timer:adjust.reset")}
          </button>
        </div>

        <p className="mb-3 text-[11px] text-slate-500">
          {t("timer:adjust.adjustment_hint", {
            sign: adjustment >= 0 ? "+" : "-",
            value: formatDuration(Math.abs(adjustment)),
          })}
        </p>

        {errorMessage && (
          <p className="mb-3 text-xs text-red-600">{errorMessage}</p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50 disabled:opacity-50"
          >
            {t("common:button.cancel")}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(adjustment)}
            disabled={pending}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {pending
              ? t("common:button.saving")
              : switchingToTaskName
                ? t("timer:adjust.confirm_switch")
                : t("timer:adjust.confirm_stop")}
          </button>
        </div>
      </div>
    </div>
  );
}
