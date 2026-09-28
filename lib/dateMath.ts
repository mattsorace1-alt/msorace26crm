// Decimal-year duration everywhere (rule 12) — "4.5 years remaining", never "4y 6mo".
export function yearsRemaining(toDateStr: string | undefined, fromDate: Date = new Date()): number | undefined {
  if (!toDateStr) return undefined;
  const to = new Date(toDateStr + "T00:00:00");
  const ms = to.getTime() - fromDate.getTime();
  return Math.round((ms / (1000 * 60 * 60 * 24 * 365.25)) * 10) / 10;
}

export function formatYearsRemaining(toDateStr: string | undefined): string {
  const y = yearsRemaining(toDateStr);
  if (y === undefined) return "—";
  return `${y} years`;
}

// Calendar-aware months + days until a date (not a flat day-count divided
// by 30) — e.g. "2 mo 14 d", so a short countdown like a listing agreement
// expiring reads naturally instead of as a big day number.
export function monthsDaysUntil(
  toDateStr: string | undefined,
  fromDate: Date = new Date()
): { months: number; days: number; overdue: boolean } | undefined {
  if (!toDateStr) return undefined;
  const to = new Date(toDateStr + "T00:00:00");
  const from = new Date(fromDate);
  from.setHours(0, 0, 0, 0);
  const overdue = to.getTime() < from.getTime();
  const [earlier, later] = overdue ? [to, from] : [from, to];

  let months = (later.getFullYear() - earlier.getFullYear()) * 12 + (later.getMonth() - earlier.getMonth());
  const cursor = new Date(earlier);
  cursor.setMonth(cursor.getMonth() + months);
  if (cursor.getTime() > later.getTime()) {
    months -= 1;
    cursor.setMonth(cursor.getMonth() - 1);
  }
  const days = Math.round((later.getTime() - cursor.getTime()) / (1000 * 60 * 60 * 24));
  return { months, days, overdue };
}

export function formatMonthsDaysUntil(toDateStr: string | undefined): string {
  const r = monthsDaysUntil(toDateStr);
  if (!r) return "—";
  const parts: string[] = [];
  if (r.months) parts.push(`${r.months} mo`);
  parts.push(`${r.days} d`);
  const label = parts.join(" ");
  return r.overdue ? `${label} overdue` : label;
}
