import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useTimerLifecycle } from "../../hooks/useTimer";
import Sidebar from "./Sidebar";

type Props = {
  children: ReactNode;
};

export default function AppShell({ children }: Props) {
  const { t } = useTranslation("common");
  useTimerLifecycle();
  return (
    <div className="flex h-full w-full flex-col bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
        <h1 className="text-sm font-semibold tracking-tight">{t("app.name")}</h1>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto p-3">{children}</main>
      </div>
    </div>
  );
}
