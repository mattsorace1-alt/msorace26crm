// "9:00 AM" from a "09:00" (or "9:00") 24-hour input value — every task
// time is stored as a 24-hour "HH:MM" string, but displayed as plain text
// (not through a locale-aware <input type="time">) should never show
// military time anywhere in the CRM.
export function fmtTime(t: string) {
  const [hStr, m] = t.split(":");
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return t;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${m} ${period}`;
}
