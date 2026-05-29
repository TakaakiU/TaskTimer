import {
  CheckCircle2,
  Clock,
  GripVertical,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { CSSProperties, HTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import type { Task } from "../../types/task";
import TimerButton from "../timer/TimerButton";
import TimerDisplay from "../timer/TimerDisplay";

type DragHandleProps = HTMLAttributes<HTMLButtonElement> & {
  ref?: React.Ref<HTMLButtonElement>;
};

type Props = {
  task: Task;
  variant?: "active" | "completed";
  style?: CSSProperties;
  isDragging?: boolean;
  isTimerRunning?: boolean;
  elapsedSeconds?: number;
  timerPending?: boolean;
  dragHandleProps?: DragHandleProps;
  onTimerToggle?: () => void;
  onEdit?: () => void;
  onComplete?: () => void;
  onRestore?: () => void;
  onDelete: () => void;
};

export default function TaskCard({
  task,
  variant = "active",
  style,
  isDragging,
  isTimerRunning = false,
  elapsedSeconds = 0,
  timerPending,
  dragHandleProps,
  onTimerToggle,
  onEdit,
  onComplete,
  onRestore,
  onDelete,
}: Props) {
  const { t } = useTranslation(["common", "tasks"]);
  const isCompleted = variant === "completed";

  return (
    <div
      style={style}
      className={[
        "flex items-stretch gap-1 rounded-md border bg-white p-2 shadow-sm transition-colors",
        isTimerRunning
          ? "border-emerald-400 ring-1 ring-emerald-200"
          : isDragging
            ? "border-slate-400 opacity-60"
            : "border-slate-200 hover:border-slate-300",
      ].join(" ")}
    >
      {!isCompleted && (
        <button
          type="button"
          aria-label={t("tasks:card.drag_handle")}
          {...dragHandleProps}
          className="cursor-grab touch-none rounded p-1 text-slate-400 hover:bg-slate-100 active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}

      <div className="min-w-0 flex-1 pt-0.5">
        <p className="truncate text-sm font-medium leading-tight text-slate-900">
          {task.name}
        </p>
        {task.description && (
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">
            {task.description}
          </p>
        )}
        {isTimerRunning && (
          <p className="mt-1 flex items-center gap-1 text-xs">
            <Clock className="h-3 w-3 text-emerald-600" />
            <TimerDisplay seconds={elapsedSeconds} active />
          </p>
        )}
      </div>

      {isCompleted ? (
        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton
            label={t("common:button.restore")}
            onClick={() => onRestore?.()}
            variant="success"
          >
            <RotateCcw className="h-3 w-3" />
          </IconButton>
          <IconButton
            label={t("common:button.delete")}
            onClick={onDelete}
            variant="danger"
          >
            <Trash2 className="h-3 w-3" />
          </IconButton>
        </div>
      ) : (
        <div className="flex shrink-0 flex-col items-end justify-between gap-1">
          <TimerButton
            state={isTimerRunning ? "running" : "idle"}
            onClick={() => onTimerToggle?.()}
            disabled={timerPending}
          />
          <div className="flex gap-0.5">
            <IconButton
              label={t("common:button.edit")}
              onClick={() => onEdit?.()}
            >
              <Pencil className="h-3 w-3" />
            </IconButton>
            <IconButton
              label={t("common:button.complete")}
              onClick={() => onComplete?.()}
              variant="success"
            >
              <CheckCircle2 className="h-3 w-3" />
            </IconButton>
            <IconButton
              label={t("common:button.delete")}
              onClick={onDelete}
              variant="danger"
            >
              <Trash2 className="h-3 w-3" />
            </IconButton>
          </div>
        </div>
      )}
    </div>
  );
}

type IconButtonProps = {
  label: string;
  variant?: "default" | "success" | "danger";
  onClick: () => void;
  children: React.ReactNode;
};

function IconButton({
  label,
  variant = "default",
  onClick,
  children,
}: IconButtonProps) {
  const cls =
    variant === "danger"
      ? "text-slate-500 hover:bg-red-50 hover:text-red-600"
      : variant === "success"
        ? "text-slate-500 hover:bg-emerald-50 hover:text-emerald-600"
        : "text-slate-500 hover:bg-slate-100 hover:text-slate-900";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`rounded p-1 ${cls}`}
    >
      {children}
    </button>
  );
}
