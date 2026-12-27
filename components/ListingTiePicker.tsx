"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { dealTitle } from "@/lib/dealDisplay";

// Local-state counterpart to ListingActivityMultiSelect, for picking which
// listing(s) a not-yet-created contact should be tied to — the actual
// listingActivity rows get created right after the contact itself, once a
// real contactId exists (the caller loops `dealIds` through
// listingActivity.create in its own doCreate()). Supports more than one —
// a contact can show interest in multiple listings at once.
export default function ListingTiePicker({
  dealIds,
  onChange,
  autoSuggested,
}: {
  dealIds: Id<"deals">[];
  onChange: (next: Id<"deals">[]) => void;
  // Shown as a small note when the current selection came from the active
  // workspace's linked listing rather than a manual pick — lets the user
  // know why something's already selected, and that it's fine to remove.
  autoSuggested?: boolean;
}) {
  const deals = useQuery(api.deals.list);
  if (!deals) return null;

  const listings = deals.filter((d) => d.isListing);
  const tied = listings.filter((d) => dealIds.includes(d._id));
  const untied = listings.filter((d) => !dealIds.includes(d._id));

  return (
    <div>
      <label className="field-label">
        Tie to listing(s) <span className="text-xs" style={{ color: "var(--text-dimmer)" }}>(optional)</span>
      </label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 4 }}>
        {tied.map((d) => (
          <span key={d._id} className="tag-pill" style={{ display: "inline-flex", alignItems: "center", gap: 5, margin: 0 }}>
            {dealTitle(d)} - {d.address}
            <button
              type="button"
              onClick={() => onChange(dealIds.filter((id) => id !== d._id))}
              style={{ border: "none", background: "none", cursor: "pointer", padding: 0, lineHeight: 1, color: "var(--text-dimmer)", fontSize: 13 }}
            >
              ×
            </button>
          </span>
        ))}
        {tied.length === 0 && <span style={{ fontSize: 12, color: "var(--text-dimmer)" }}>None selected</span>}
      </div>
      {untied.length > 0 && (
        <select
          className="input"
          value=""
          onChange={(e) => { if (e.target.value) onChange([...dealIds, e.target.value as Id<"deals">]); }}
        >
          <option value="">+ Tie to listing…</option>
          {untied.map((d) => <option key={d._id} value={d._id}>{dealTitle(d)} - {d.address}</option>)}
        </select>
      )}
      {autoSuggested && tied.length > 0 && (
        <p className="text-xs mt-1" style={{ color: "var(--text-dimmer)" }}>
          Pre-filled from your active workspace — remove it if this contact doesn&apos;t relate to that listing.
        </p>
      )}
    </div>
  );
}
