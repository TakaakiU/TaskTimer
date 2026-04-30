import { useTranslation } from "react-i18next";
import type { AggregationMode } from "../../types/summary";

const MODES: AggregationMode[] = [
  "raw_sum",
  "wall_clock_unique",
  "equal_split",
];

type Props = {
  value: AggregationMode;
  onChange: (mode: AggregationMode) => void;
};

export default function ModeSelector({ value, onChange }: Props) {
  const { t } = useTranslation("summary");
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
        {t("mode.label")}
      </span>
      <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
        {MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => onChange(mode)}
            title={t(`mode.${mode}.description`)}
            className={[
              "rounded px-2 py-1 text-[11px] transition-colors",
              value === mode
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100",
            ].join(" ")}
          >
            {t(`mode.${mode}.label`)}
          </button>
        ))}
      </div>
    </div>
  );
}
