import { NavLink } from "react-router-dom";
import { ListChecks, BarChart3, Settings } from "lucide-react";

const items = [
  { to: "/", label: "タスク", Icon: ListChecks },
  { to: "/summary", label: "サマリー", Icon: BarChart3 },
  { to: "/settings", label: "設定", Icon: Settings },
] as const;

export default function Sidebar() {
  return (
    <nav className="flex w-14 flex-col items-center gap-1 border-r border-slate-200 bg-white py-2">
      {items.map(({ to, label, Icon }) => (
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
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
