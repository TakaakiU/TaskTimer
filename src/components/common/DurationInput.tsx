import { Minus, Plus } from "lucide-react";
import { ChangeEvent } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  totalSeconds: number;
  onChange: (totalSeconds: number) => void;
  min?: number;
  /** Increment/decrement applied by the +/- buttons. Defaults to 30 minutes. */
  stepSeconds?: number;
  ariaLabel?: string;
};

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;
const DEFAULT_STEP = 30 * SECONDS_PER_MINUTE;

export default function DurationInput({
  totalSeconds,
  onChange,
  min = 0,
  stepSeconds = DEFAULT_STEP,
  ariaLabel,
}: Props) {
  const { t } = useTranslation("common");

  const clamp = (v: number) => Math.max(min, Math.floor(v));

  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((totalSeconds % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;

  // Re-derive the total from the three fields. Over-large minute/second values
  // (e.g. typing "90" minutes) are accepted and normalize on the next render.
  const emit = (h: number, m: number, s: number) => {
    onChange(clamp(h * SECONDS_PER_HOUR + m * SECONDS_PER_MINUTE + s));
  };

  const fieldValue = (e: ChangeEvent<HTMLInputElement>) => {
    const n = Number(e.target.value);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  };

  const bump = (deltaSeconds: number) => {
    onChange(clamp(totalSeconds + deltaSeconds));
  };

  const stepLabel = Math.round(stepSeconds / SECONDS_PER_MINUTE);

  const inputClass =
    "w-12 rounded-md border border-slate-300 px-1.5 py-1 text-center text-sm tabular-nums focus:border-slate-900 focus:outline-none";

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1"
    >
      <button
        type="button"
        onClick={() => bump(-stepSeconds)}
        className="rounded-md border border-slate-300 p-1 text-slate-600 hover:bg-slate-100"
        aria-label={`-${stepLabel} min`}
        title={`-${stepLabel} min`}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>

      <input
        type="number"
        min={0}
        value={hours}
        onChange={(e) => emit(fieldValue(e), minutes, seconds)}
        aria-label={t("duration.hours")}
        className={inputClass}
      />
      <span className="text-xs text-slate-500">{t("duration.h")}</span>

      <input
        type="number"
        min={0}
        value={minutes}
        onChange={(e) => emit(hours, fieldValue(e), seconds)}
        aria-label={t("duration.minutes")}
        className={inputClass}
      />
      <span className="text-xs text-slate-500">{t("duration.m")}</span>

      <input
        type="number"
        min={0}
        value={seconds}
        onChange={(e) => emit(hours, minutes, fieldValue(e))}
        aria-label={t("duration.seconds")}
        className={inputClass}
      />
      <span className="text-xs text-slate-500">{t("duration.s")}</span>

      <button
        type="button"
        onClick={() => bump(stepSeconds)}
        className="rounded-md border border-slate-300 p-1 text-slate-600 hover:bg-slate-100"
        aria-label={`+${stepLabel} min`}
        title={`+${stepLabel} min`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
