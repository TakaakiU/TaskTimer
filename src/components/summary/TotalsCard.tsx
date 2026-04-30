import { useTranslation } from "react-i18next";
import { formatDuration } from "../../lib/formatters";
import type { AggregationMode, Summary } from "../../types/summary";

type Props = {
  summary: Summary;
  mode: AggregationMode;
};

function selectTotal(summary: Summary, mode: AggregationMode): number {
  switch (mode) {
    case "raw_sum":
      return summary.total_seconds;
    case "wall_clock_unique":
      return summary.wall_clock_seconds;
    case "equal_split":
      return summary.equal_split_seconds;
  }
}

export default function TotalsCard({ summary, mode }: Props) {
  const { t } = useTranslation("summary");
  const primary = selectTotal(summary, mode);
  const overlap = summary.total_seconds - summary.wall_clock_seconds;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
        {t(`mode.${mode}.label`)}
      </p>
      <p className="mt-1 font-mono text-2xl tabular-nums text-slate-900">
        {formatDuration(primary)}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
        <Stat label={t("mode.raw_sum.short")} value={summary.total_seconds} />
        <Stat
          label={t("mode.wall_clock_unique.short")}
          value={summary.wall_clock_seconds}
        />
        <Stat
          label={t("mode.equal_split.short")}
          value={summary.equal_split_seconds}
        />
      </div>
      {overlap > 0 && (
        <p className="mt-2 text-[10px] text-slate-500">
          {t("overlap_hint", { value: formatDuration(overlap) })}
        </p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-slate-50 px-2 py-1">
      <p className="text-[9px] uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="font-mono tabular-nums text-slate-700">
        {formatDuration(value)}
      </p>
    </div>
  );
}
