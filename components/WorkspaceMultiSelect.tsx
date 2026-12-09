"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

// PinToWorkspace is a single-click shortcut scoped to whichever workspace
// is currently active. This is the full picture: every workspace this
// record is pinned to — listed directly, not hidden behind a click, and
// scrollable once there are several — with an "x" to unpin and a select
// to pin another. The CRM's own rule-based matching (dealMatchesWorkspace
// etc.) keeps running underneath this exactly as before; this only
// controls the explicit pinned-membership layer.
export default function WorkspaceMultiSelect({
  kind,
  recordId,
}: {
  kind: "contact" | "account" | "deal" | "task";
  recordId: string;
}) {
  const workspaces = useQuery(api.workspaces.list);
  const togglePin = useMutation(api.workspaces.togglePin);

  if (!workspaces || workspaces.length === 0) return null;

  const pinnedField =
    kind === "contact" ? "pinnedContactIds" : kind === "account" ? "pinnedAccountIds" : kind === "deal" ? "pinnedDealIds" : "pinnedTaskIds";
  // pinnedTaskIds (and in principle any of these) is optional in the
  // schema — older workspace docs created before a field existed simply
  // don't have it, so it has to fall back to an empty array rather than
  // throwing on .includes.
  const pinnedIn = workspaces.filter((ws) => ((ws[pinnedField] as string[] | undefined) ?? []).includes(recordId));
  const unpinned = workspaces.filter((ws) => !((ws[pinnedField] as string[] | undefined) ?? []).includes(recordId));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 220 }}>
      <div style={{ maxHeight: 64, overflowY: "auto", display: "flex", flexDirection: "column", gap: 3 }}>
        {pinnedIn.length === 0 ? (
          <span style={{ fontSize: 11.5, color: "var(--text-dimmer)" }}>Not pinned</span>
        ) : (
          pinnedIn.map((ws) => (
            <span key={ws._id} className="tag-pill" style={{ display: "inline-flex", alignItems: "center", gap: 5, width: "fit-content", margin: 0 }}>
              <span style={{ width: 6, height: 6, borderRadius: 999, background: ws.color, display: "inline-block", flexShrink: 0 }} />
              {ws.name}
              <button
                type="button"
                onClick={() => togglePin({ id: ws._id, kind, recordId })}
                title={`Unpin from ${ws.name}`}
                style={{ border: "none", background: "none", cursor: "pointer", padding: 0, lineHeight: 1, color: "var(--text-dimmer)", fontSize: 13 }}
              >
                ×
              </button>
            </span>
          ))
        )}
      </div>
      {unpinned.length > 0 && (
        <select
          className="input"
          style={{ fontSize: 11, padding: "3px 6px" }}
          value=""
          onChange={(e) => {
            if (e.target.value) togglePin({ id: e.target.value as Id<"workspaces">, kind, recordId });
          }}
        >
          <option value="">+ Pin to workspace…</option>
          {unpinned.map((ws) => <option key={ws._id} value={ws._id}>{ws.name}</option>)}
        </select>
      )}
    </div>
  );
}
