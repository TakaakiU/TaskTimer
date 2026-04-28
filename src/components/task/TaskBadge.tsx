import type { TaskStatus } from "../../types/task";

const styles: Record<TaskStatus, string> = {
  active: "bg-emerald-100 text-emerald-700",
  completed: "bg-slate-200 text-slate-600",
  archived: "bg-slate-100 text-slate-500",
};

const labels: Record<TaskStatus, string> = {
  active: "進行中",
  completed: "完了",
  archived: "アーカイブ",
};

type Props = {
  status: TaskStatus;
};

export default function TaskBadge({ status }: Props) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}
