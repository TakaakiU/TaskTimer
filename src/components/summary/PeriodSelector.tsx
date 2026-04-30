import { ChevronLeft, ChevronRight } from "lucide-react";
import { ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  formatPeriodLabel,
  isCurrentPeriod,
  rangeFor,
  shiftAnchor,
  todaySelection,
  type Granularity,
  type PeriodSelection,
} from "../../lib/dateRange";

const GRANULARITIES: Granularity[] = ["day", "week", "month"];

type Props = {
  value: PeriodSelection;
  onChange: (next: PeriodSelection) => void;
};

export default function PeriodSelector({ value, onChange }: Props) {
  const { t, i18n } = useTranslation("summary");
  const current = isCurrentPeriod(value);
  const label = formatPeriodLabel(value, i18n.language);
  const range = rangeFor(value);

  const handleAnchorChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (!e.target.value) return;
    onChange({ ...value, anchor: e.target.value });
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange(todaySelection(value.granularity))}
          disabled={current}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          {t("period.today_button")}
        </button>
        <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
          {GRANULARITIES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => onChange({ ...value, granularity: g })}
              className={[
                "rounded px-2 py-0.5 text-[11px] transition-colors",
                value.granularity === g
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100",
              ].join(" ")}
            >
              {t(`period.granularity.${g}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={t("period.prev")}
          onClick={() => onChange(shiftAnchor(value, -1))}
          className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <input
          type="date"
          value={value.anchor}
          onChange={handleAnchorChange}
          className="flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-[11px] tabular-nums hover:bg-slate-50 focus:border-slate-900 focus:outline-none"
        />
        <button
          type="button"
          aria-label={t("period.next")}
          onClick={() => onChange(shiftAnchor(value, 1))}
          className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="px-1 text-[10px] text-slate-500">
        {label}
        {current && (
          <span className="ml-1 text-emerald-600">
            ({t(`period.current_indicator.${value.granularity}`)})
          </span>
        )}
        {value.granularity !== "day" && (
          <span className="ml-1 text-slate-400">
            [{range.date_from} 〜 {range.date_to}]
          </span>
        )}
      </p>
    </div>
  );
}
