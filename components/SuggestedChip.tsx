"use client";

// A non-destructive "Suggested: X — click to apply" affordance shown next
// to a blank Type/Subtype field whose tenant implies an obvious value (see
// lib/tenantTypes.ts). Clicking applies it; leaving it alone changes
// nothing, so it's purely a nudge, never an auto-write.
export default function SuggestedChip({ label, onApply }: { label: string; onApply: () => void }) {
  return (
    <button
      type="button"
      className="text-xs hover:underline block mt-0.5"
      style={{ color: "var(--text-dim)" }}
      onClick={onApply}
      title={`Apply suggested: ${label}`}
    >
      Suggested: {label}
    </button>
  );
}
