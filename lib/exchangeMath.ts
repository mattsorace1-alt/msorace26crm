// Shared by the Active 1031 Exchanges table/add-form and anything that
// previews an exchange's numbers before saving (e.g. converting an
// Upcoming Exchange into an Active one).

// Live preview only — the exchanges.create/update mutations are the real
// source of truth for the saved deadline45/deadline180.
export function addDaysPreview(dateStr: string, days: number): string | undefined {
  if (!dateStr) return undefined;
  const d = new Date(dateStr + "T00:00:00Z");
  if (Number.isNaN(d.getTime())) return undefined;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function ltv(debtAmount: number | undefined, value: number | undefined) {
  if (!debtAmount || !value) return undefined;
  return Math.round((debtAmount / value) * 100 * 10) / 10;
}

// "35.2%–45.0%" from debt against the low/high range (a smaller estimated
// value means more leverage, so min value -> the high end of the LTV range
// and vice versa) — falls back to a single "%" when only one side of the
// range is known.
export function ltvRangeText(debtAmount: number | undefined, min: number | undefined, max: number | undefined) {
  const hi = ltv(debtAmount, min);
  const lo = ltv(debtAmount, max);
  if (lo === undefined && hi === undefined) return "—";
  if (lo === undefined || hi === undefined || lo === hi) return `${lo ?? hi}%`;
  return `${lo}%–${hi}%`;
}
