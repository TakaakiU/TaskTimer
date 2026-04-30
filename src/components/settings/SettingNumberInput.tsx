import { ChangeEvent } from "react";

type Props = {
  label: string;
  description?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unitLabel?: string;
  onChange: (next: number) => void;
};

export default function SettingNumberInput({
  label,
  description,
  value,
  min = 1,
  max,
  step = 1,
  unitLabel,
  onChange,
}: Props) {
  const handleInput = (e: ChangeEvent<HTMLInputElement>) => {
    const v = Number(e.target.value);
    if (Number.isFinite(v)) {
      let clamped = Math.max(min, v);
      if (max !== undefined) clamped = Math.min(max, clamped);
      onChange(clamped);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-2.5 py-2">
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-slate-800">
          {label}
        </span>
        {description && (
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {description}
          </span>
        )}
      </div>
      <div className="inline-flex shrink-0 items-center gap-1">
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={handleInput}
          className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-xs tabular-nums focus:border-slate-900 focus:outline-none"
        />
        {unitLabel && (
          <span className="text-[10px] text-slate-500">{unitLabel}</span>
        )}
      </div>
    </div>
  );
}
