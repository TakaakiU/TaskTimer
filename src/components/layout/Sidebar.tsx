import { BarChart3, ListChecks, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router-dom";

const items = [
  { to: "/", labelKey: "nav.tasks", Icon: ListChecks },
  { to: "/summary", labelKey: "nav.summary", Icon: BarChart3 },
  { to: "/settings", labelKey: "nav.settings", Icon: Settings },
] as const;

export default function Sidebar() {
  const { t } = useTranslation("common");
  return (
    <nav className="flex w-14 flex-col items-center gap-1 border-r border-slate-200 bg-white py-2">
      {items.map(({ to, labelKey, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          className={({ isActive }) =>
            [
              "flex w-12 flex-col items-center gap-0.5 rounded-md px-1 py-2 text-[10px] transition-colors",
              isActive
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100",
            ].join(" ")
          }
        >
          <Icon className="h-4 w-4" />
          <span>{t(labelKey)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
