export type RangePreset = "today" | "week" | "month";

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function rangeFor(preset: RangePreset): {
  date_from: string;
  date_to: string;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayStr = formatLocalDate(today);

  if (preset === "today") {
    return { date_from: todayStr, date_to: todayStr };
  }

  if (preset === "week") {
    const day = today.getDay();
    const diffToMonday = (day + 6) % 7;
    const monday = new Date(today);
    monday.setDate(today.getDate() - diffToMonday);
    return { date_from: formatLocalDate(monday), date_to: todayStr };
  }

  const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  return {
    date_from: formatLocalDate(firstOfMonth),
    date_to: todayStr,
  };
}
