import { Activity } from "lucide-react";
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { useTimerLifecycle } from "../../hooks/useTimer";
import {
  useRecoveryQueue,
  useSnapshotPersistence,
} from "../../hooks/useSnapshot";
import { useSettingsApply } from "../../hooks/useSettingsApply";
import { snapshotCommands } from "../../lib/tauriCommands";
import { useTimerStore } from "../../stores/timerStore";
import { useTasks } from "../../hooks/useTasks";
import type { RecoveryAction } from "../../types/snapshot";
import RestoreDialog from "../common/RestoreDialog";
import Sidebar from "./Sidebar";

type Props = {
  children: ReactNode;
};

export default function AppShell({ children }: Props) {
  const { t } = useTranslation(["common", "timer"]);
  useSettingsApply();
  useTimerLifecycle();
  useSnapshotPersistence();

  const runningCount = useTimerStore((s) => s.runningEntries.length);
  const hydrate = useTimerStore((s) => s.hydrate);
  const { queue: pending, dequeue } = useRecoveryQueue();
  const { data: tasks = [] } = useTasks("active");
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const taskNameFor = (taskId: string): string =>
    tasks.find((task) => task.id === taskId)?.name ?? "—";

  const handleResolve = async (entryId: string, action: RecoveryAction) => {
    setResolvingId(entryId);
    try {
      await snapshotCommands.resolve(entryId, action);
      dequeue(entryId);
      await hydrate();
    } catch (err) {
      console.error("recovery resolve failed", err);
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
        <h1 className="text-sm font-semibold tracking-tight">{t("app.name")}</h1>
        {runningCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
            <Activity className="h-3 w-3" />
            {t("timer:concurrent_count", { count: runningCount })}
          </span>
        )}
      </header>
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto p-3 [scrollbar-gutter:stable]">
          {children}
        </main>
      </div>

      {pending.length > 0 && (
        <RestoreDialog
          recoveries={pending}
          taskNameFor={taskNameFor}
          pendingEntryId={resolvingId}
          onResolve={handleResolve}
        />
      )}
    </div>
  );
}
