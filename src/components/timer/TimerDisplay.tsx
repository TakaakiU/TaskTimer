import { formatDuration } from "../../lib/formatters";

type Props = {
  seconds: number;
  active?: boolean;
  className?: string;
};

export default function TimerDisplay({ seconds, active, className }: Props) {
  return (
    <span
      className={[
        "tabular-nums",
        active ? "text-emerald-700 font-semibold" : "text-slate-600",
        className ?? "",
      ].join(" ")}
    >
      {formatDuration(seconds)}
    </span>
  );
}
