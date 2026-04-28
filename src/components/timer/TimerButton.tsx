import { Play, Square } from "lucide-react";
import { useTranslation } from "react-i18next";

type Props = {
  state: "idle" | "running" | "other_running";
  onClick: () => void;
  disabled?: boolean;
};

export default function TimerButton({ state, onClick, disabled }: Props) {
  const { t } = useTranslation("timer");

  const isRunning = state === "running";
  const label = isRunning
    ? t("button.stop")
    : state === "other_running"
      ? t("button.switch")
      : t("button.start");

  const cls = isRunning
    ? "bg-red-600 hover:bg-red-700 text-white"
    : state === "other_running"
      ? "bg-amber-500 hover:bg-amber-600 text-white"
      : "bg-emerald-600 hover:bg-emerald-700 text-white";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-md p-1.5 ${cls} disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {isRunning ? (
        <Square className="h-3.5 w-3.5" fill="currentColor" />
      ) : (
        <Play className="h-3.5 w-3.5" fill="currentColor" />
      )}
    </button>
  );
}
