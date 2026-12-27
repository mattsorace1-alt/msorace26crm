"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { dealTitle } from "@/lib/dealDisplay";

// The listingActivity counterpart to WorkspaceMultiSelect — every listing
// this contact is tied to, listed directly with an "x" to untie, plus a
// select to tie another, same visual pattern as the Workspaces column/
// detail-view block. Scoped to contacts only (listingActivity has no
// account/deal/task side), and the "tie to" picker only offers deals
// flagged isListing — a sold/closed deal has no "who's shown interest"
// concept left to add to.
export default function ListingActivityMultiSelect({ contactId }: { contactId: Id<"contacts"> }) {
  const rows = useQuery(api.listingActivity.byContact, { contactId });
  const deals = useQuery(api.deals.list);
  const create = useMutation(api.listingActivity.create);
  const removeRow = useMutation(api.listingActivity.remove);

  if (!rows || !deals) return null;

  const tiedDealIds = new Set(rows.map((r) => r.dealId));
  const untied = deals.filter((d) => d.isListing && !tiedDealIds.has(d._id));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 220 }}>
      <div style={{ maxHeight: 64, overflowY: "auto", display: "flex", flexDirection: "column", gap: 3 }}>
        {rows.length === 0 ? (
          <span style={{ fontSize: 11.5, color: "var(--text-dimmer)" }}>Not tied to a listing</span>
        ) : (
          rows.map((r) => (
            <span key={r._id} className="tag-pill" style={{ display: "inline-flex", alignItems: "center", gap: 5, width: "fit-content", margin: 0 }}>
              {r.deal ? `${r.deal.title} - ${r.deal.address}` : "Deleted listing"}
              <button
                type="button"
                onClick={() => removeRow({ id: r._id })}
                title={r.deal ? `Untie from ${r.deal.title}` : "Remove"}
                style={{ border: "none", background: "none", cursor: "pointer", padding: 0, lineHeight: 1, color: "var(--text-dimmer)", fontSize: 13 }}
              >
                ×
              </button>
            </span>
          ))
        )}
      </div>
      {untied.length > 0 && (
        <select
          className="input"
          style={{ fontSize: 11, padding: "3px 6px" }}
          value=""
          onChange={(e) => {
            if (e.target.value) create({ dealId: e.target.value as Id<"deals">, contactId });
          }}
        >
          <option value="">+ Tie to listing…</option>
          {untied.map((d) => <option key={d._id} value={d._id}>{dealTitle(d)} - {d.address}</option>)}
        </select>
      )}
    </div>
  );
}
