export type Granularity = "day" | "week" | "month";

export type PeriodSelection = {
  granularity: Granularity;
  anchor: string;
};

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseLocalDate(yyyymmdd: string): Date {
  const [y, m, d] = yyyymmdd.split("-").map((s) => parseInt(s, 10));
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function todayLocalString(): string {
  return formatLocalDate(new Date());
}

export function todaySelection(
  granularity: Granularity = "day",
): PeriodSelection {
  return { granularity, anchor: todayLocalString() };
}

export function rangeFor(selection: PeriodSelection): {
  date_from: string;
  date_to: string;
} {
  const anchor = parseLocalDate(selection.anchor);

  if (selection.granularity === "day") {
    return { date_from: selection.anchor, date_to: selection.anchor };
  }

  if (selection.granularity === "week") {
    const weekday = anchor.getDay();
    const diffToMonday = (weekday + 6) % 7;
    const monday = new Date(anchor);
    monday.setDate(anchor.getDate() - diffToMonday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return {
      date_from: formatLocalDate(monday),
      date_to: formatLocalDate(sunday),
    };
  }

  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return {
    date_from: formatLocalDate(first),
    date_to: formatLocalDate(last),
  };
}

export function shiftAnchor(
  selection: PeriodSelection,
  direction: -1 | 1,
): PeriodSelection {
  const anchor = parseLocalDate(selection.anchor);

  if (selection.granularity === "day") {
    anchor.setDate(anchor.getDate() + direction);
  } else if (selection.granularity === "week") {
    anchor.setDate(anchor.getDate() + direction * 7);
  } else {
    anchor.setMonth(anchor.getMonth() + direction);
  }

  return { ...selection, anchor: formatLocalDate(anchor) };
}

export function isCurrentPeriod(selection: PeriodSelection): boolean {
  const a = rangeFor(selection);
  const b = rangeFor(todaySelection(selection.granularity));
  return a.date_from === b.date_from && a.date_to === b.date_to;
}

export function formatPeriodLabel(selection: PeriodSelection): string {
  const range = rangeFor(selection);

  // Pass undefined as the locale so Intl uses the OS / runtime default.
  // Date formatting is intentionally OS-driven; the i18n setting is
  // reserved for translating UI strings only.
  if (selection.granularity === "day") {
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(parseLocalDate(range.date_from));
  }

  if (selection.granularity === "week") {
    const fmt = new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
    });
    return `${fmt.format(parseLocalDate(range.date_from))} 〜 ${fmt.format(
      parseLocalDate(range.date_to),
    )}`;
  }

  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
  }).format(parseLocalDate(range.date_from));
}
