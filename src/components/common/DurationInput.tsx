import { Minus, Plus } from "lucide-react";
import { ChangeEvent } from "react";

type Props = {
  totalSeconds: number;
  onChange: (totalSeconds: number) => void;
  min?: number;
  step?: number;
  ariaLabel?: string;
};

const SECONDS_PER_MINUTE = 60;

export default function DurationInput({
  totalSeconds,
  onChange,
  min = 0,
  step = 60,
  ariaLabel,
}: Props) {
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);

  const clamp = (v: number) => Math.max(min, v);

  const handleInput = (e: ChangeEvent<HTMLInputElement>) => {
    const m = Number(e.target.value);
    if (Number.isFinite(m)) {
      onChange(clamp(m * SECONDS_PER_MINUTE));
    }
  };

  const bump = (deltaSeconds: number) => {
    onChange(clamp(totalSeconds + deltaSeconds));
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1"
    >
      <button
        type="button"
        onClick={() => bump(-step)}
        className="rounded-md border border-slate-300 p-1 text-slate-600 hover:bg-slate-100"
        aria-label="-1 min"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        value={minutes}
        onChange={handleInput}
        className="w-16 rounded-md border border-slate-300 px-2 py-1 text-center text-sm tabular-nums focus:border-slate-900 focus:outline-none"
      />
      <span className="text-xs text-slate-500">min</span>
      <button
        type="button"
        onClick={() => bump(step)}
        className="rounded-md border border-slate-300 p-1 text-slate-600 hover:bg-slate-100"
        aria-label="+1 min"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
