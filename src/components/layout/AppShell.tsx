import { Activity } from "lucide-react";
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useTimerLifecycle } from "../../hooks/useTimer";
import { useTimerStore } from "../../stores/timerStore";
import Sidebar from "./Sidebar";

type Props = {
  children: ReactNode;
};

export default function AppShell({ children }: Props) {
  const { t } = useTranslation(["common", "timer"]);
  useTimerLifecycle();
  const runningCount = useTimerStore((s) => s.runningEntries.length);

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
        <main className="flex-1 overflow-y-auto p-3">{children}</main>
      </div>
    </div>
  );
}
