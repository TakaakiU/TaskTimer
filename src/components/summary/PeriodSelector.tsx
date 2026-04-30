import { useTranslation } from "react-i18next";
import type { RangePreset } from "../../lib/dateRange";

const PRESETS: RangePreset[] = ["today", "week", "month"];

type Props = {
  value: RangePreset;
  onChange: (preset: RangePreset) => void;
};

export default function PeriodSelector({ value, onChange }: Props) {
  const { t } = useTranslation("summary");
  return (
    <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
      {PRESETS.map((preset) => (
        <button
          key={preset}
          type="button"
          onClick={() => onChange(preset)}
          className={[
            "rounded px-2 py-1 text-[11px] transition-colors",
            value === preset
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-100",
          ].join(" ")}
        >
          {t(`period.${preset}`)}
        </button>
      ))}
    </div>
  );
}
