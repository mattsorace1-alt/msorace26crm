"use client";

// Date-preset quick buttons on any date field involved in scheduling a
// task or reminder (BUILD_SPEC §3 Tasks/Calendar).
function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
function addMonths(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

const PRESETS: Array<{ label: string; get: () => string }> = [
  { label: "Tomorrow", get: () => addDays(1) },
  { label: "1 week", get: () => addDays(7) },
  { label: "1 month", get: () => addMonths(1) },
  { label: "6 months", get: () => addMonths(6) },
];

export default function DatePresets({ onPick }: { onPick: (date: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5 mt-1.5">
      {PRESETS.map((p) => (
        <button
          key={p.label}
          type="button"
          className="pill pill-slate"
          style={{ cursor: "pointer" }}
          onClick={() => onPick(p.get())}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
