// A small inline flag shown next to a row's name when it's part of a
// detected duplicate group (see convex/duplicates.ts) — not a link to
// anywhere, just a heads-up to go compare it against the other record.
export default function DuplicateBadge() {
  return (
    <span
      className="text-xs font-semibold ml-2 align-middle"
      style={{ color: "var(--danger-text)" }}
      title="Shares an email, phone, website, or name with another record — worth a look."
    >
      Duplicate
    </span>
  );
}
