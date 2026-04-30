type Option<T extends string> = {
  value: T;
  label: string;
};

type Props<T extends string> = {
  label: string;
  description?: string;
  value: T;
  options: Option<T>[];
  onChange: (next: T) => void;
};

export default function SettingSelect<T extends string>({
  label,
  description,
  value,
  options,
  onChange,
}: Props<T>) {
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
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="shrink-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-slate-900 focus:outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
