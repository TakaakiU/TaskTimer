export function formatDuration(totalSeconds: number): string {
  const sign = totalSeconds < 0 ? "-" : "";
  const abs = Math.abs(Math.floor(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${sign}${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function formatDurationShort(totalSeconds: number): string {
  const abs = Math.abs(Math.floor(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  if (h === 0) return `${m}分`;
  return `${h}時間${m}分`;
}

export function formatDateLocal(isoUtc: string): string {
  const d = new Date(isoUtc);
  return d.toLocaleString();
}

export function formatTimeLocal(isoUtc: string): string {
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/**
 * Format a local YYYY-MM-DD date string in the OS locale, including the
 * weekday abbreviation. Used by the daily-summary headers so the row
 * label reads naturally in whatever locale the user's OS is configured for.
 *
 * Example output:
 *   - ja-JP: "4月30日(木)"
 *   - en-US: "Apr 30 (Thu)"
 */
export function formatDayLabel(localDate: string): string {
  const parts = localDate.split("-").map((s) => parseInt(s, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return localDate;
  }
  const [y, m, d] = parts;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    weekday: "short",
  }).format(date);
}
