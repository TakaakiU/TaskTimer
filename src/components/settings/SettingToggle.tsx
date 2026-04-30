type Props = {
  label: string;
  description?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
};

export default function SettingToggle({
  label,
  description,
  value,
  disabled,
  onChange,
}: Props) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-2.5 py-2">
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-slate-800">
          {label}
        </span>
        {description && (
          <span className="mt-0.5 block text-[10px] text-slate-500">
            {description}
          </span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        disabled={disabled}
        onClick={() => onChange(!value)}
        className={[
          "relative h-5 w-9 shrink-0 rounded-full transition-colors",
          value ? "bg-emerald-500" : "bg-slate-300",
          disabled ? "opacity-50" : "",
        ].join(" ")}
      >
        <span
          className={[
            "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
            value ? "left-[18px]" : "left-0.5",
          ].join(" ")}
        />
      </button>
    </label>
  );
}
