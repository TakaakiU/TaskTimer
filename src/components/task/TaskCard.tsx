import { CheckCircle2, GripVertical, Pencil, Trash2 } from "lucide-react";
import type { CSSProperties, HTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import type { Task } from "../../types/task";

type DragHandleProps = HTMLAttributes<HTMLButtonElement> & {
  ref?: React.Ref<HTMLButtonElement>;
};

type Props = {
  task: Task;
  style?: CSSProperties;
  isDragging?: boolean;
  dragHandleProps?: DragHandleProps;
  onEdit: () => void;
  onComplete: () => void;
  onDelete: () => void;
};

export default function TaskCard({
  task,
  style,
  isDragging,
  dragHandleProps,
  onEdit,
  onComplete,
  onDelete,
}: Props) {
  const { t } = useTranslation(["common", "tasks"]);
  return (
    <div
      style={style}
      className={[
        "flex items-start gap-1 rounded-md border bg-white p-2 shadow-sm",
        isDragging
          ? "border-slate-400 opacity-60"
          : "border-slate-200 hover:border-slate-300",
      ].join(" ")}
    >
      <button
        type="button"
        aria-label={t("tasks:card.drag_handle")}
        {...dragHandleProps}
        className="cursor-grab touch-none rounded p-1 text-slate-400 hover:bg-slate-100 active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <div className="min-w-0 flex-1 pt-0.5">
        <p className="truncate text-sm font-medium leading-tight text-slate-900">
          {task.name}
        </p>
        {task.description && (
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500">
            {task.description}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <IconButton label={t("common:button.edit")} onClick={onEdit}>
          <Pencil className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton
          label={t("common:button.complete")}
          onClick={onComplete}
          variant="success"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
        </IconButton>
        <IconButton
          label={t("common:button.delete")}
          onClick={onDelete}
          variant="danger"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </IconButton>
      </div>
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
