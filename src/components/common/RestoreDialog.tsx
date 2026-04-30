import { Clock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ageSeconds } from "../../hooks/useSnapshot";
import { formatDurationShort } from "../../lib/formatters";
import type { Recovery, RecoveryAction } from "../../types/snapshot";

type Props = {
  recoveries: Recovery[];
  taskNameFor: (taskId: string) => string;
  pendingEntryId?: string | null;
  onResolve: (entryId: string, action: RecoveryAction) => void;
};

export default function RestoreDialog({
  recoveries,
  taskNameFor,
  pendingEntryId,
  onResolve,
}: Props) {
  const { t } = useTranslation(["recovery", "common"]);

  if (recoveries.length === 0) return null;

  const current = recoveries[0];
  const remaining = recoveries.length - 1;
  const lastSeenSec = ageSeconds(current);
  const isPending = pendingEntryId === current.entry.id;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl">
        <h3 className="mb-2 text-sm font-semibold">
          {t("recovery:title")}
        </h3>
        <p className="mb-3 text-xs text-slate-600">
          {t("recovery:message")}
        </p>

        <div className="mb-3 rounded-md border border-slate-200 bg-slate-50 p-3">
          <p className="truncate text-sm font-medium text-slate-900">
            {taskNameFor(current.entry.task_id)}
          </p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
            <Clock className="h-3 w-3" />
            {t("recovery:last_seen", {
              ago: formatDurationShort(lastSeenSec),
            })}
          </p>
        </div>

        {remaining > 0 && (
          <p className="mb-3 text-[11px] text-slate-500">
            {t("recovery:remaining", { count: remaining })}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            disabled={isPending}
            onClick={() => onResolve(current.entry.id, "continue")}
            className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {t("recovery:action.continue")}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => onResolve(current.entry.id, "cap")}
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {t("recovery:action.cap")}
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => onResolve(current.entry.id, "delete")}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          >
            {t("recovery:action.delete")}
          </button>
        </div>
      </div>
    </div>
  );
}
