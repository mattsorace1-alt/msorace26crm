// Client-side CSV parsing for bulk imports (e.g. a Crexi "My Listings"
// export) — hand-rolled rather than split(","), since a real export quotes
// fields that contain commas (addresses, descriptions) and this needs to
// handle that correctly instead of silently misaligning columns.

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  // Normalizing \r\n up front means the main loop only has to reason about
  // \n, not every line-ending variant a spreadsheet export might use.
  const s = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else {
        cell += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += c;
    }
  }
  // Last cell/row never saw its trailing delimiter.
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  // Drop fully-blank trailing lines a spreadsheet export often leaves.
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function parseNumber(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : undefined;
}

// Accepts common spreadsheet date formats (M/D/YYYY, YYYY-MM-DD) and
// normalizes to the YYYY-MM-DD the rest of the app stores dates as.
export function parseDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const m = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const [, mo, d, y] = m;
    const year = y.length === 2 ? `20${y}` : y;
    return `${year}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return undefined;
}
