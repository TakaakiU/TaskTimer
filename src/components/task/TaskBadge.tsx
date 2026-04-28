import { useTranslation } from "react-i18next";
import type { TaskStatus } from "../../types/task";

const styles: Record<TaskStatus, string> = {
  active: "bg-emerald-100 text-emerald-700",
  completed: "bg-slate-200 text-slate-600",
  archived: "bg-slate-100 text-slate-500",
};

type Props = {
  status: TaskStatus;
};

export default function TaskBadge({ status }: Props) {
  const { t } = useTranslation("tasks");
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${styles[status]}`}
    >
      {t(`status.${status}`)}
    </span>
  );
}
