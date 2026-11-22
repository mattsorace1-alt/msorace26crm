"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

// Shown on a record's detail page so "oh, this belongs in that workspace
// too" is a single click, instead of a trip back to the Workspaces page's
// pin picker. Renders nothing when no workspace is active — pinning only
// makes sense relative to the one currently in focus.
export default function PinToWorkspace({
  kind,
  recordId,
}: {
  kind: "contact" | "account" | "deal";
  recordId: string;
}) {
  const active = useQuery(api.workspaces.getActive);
  const togglePin = useMutation(api.workspaces.togglePin);

  if (!active) return null;

  const pinnedField = kind === "contact" ? "pinnedContactIds" : kind === "account" ? "pinnedAccountIds" : "pinnedDealIds";
  const isPinned = (active[pinnedField] as string[]).includes(recordId);

  return (
    <button
      type="button"
      className={isPinned ? "pill pill-blue" : "pill pill-slate"}
      style={{ border: "none", cursor: "pointer", fontFamily: "inherit" }}
      onClick={() => togglePin({ id: active._id, kind, recordId })}
      title={isPinned ? `Pinned to ${active.name} — click to unpin` : `Pin to ${active.name}`}
    >
      <span style={{ width: 6, height: 6, borderRadius: 999, background: active.color, display: "inline-block", marginRight: 6 }} />
      {isPinned ? `Pinned to ${active.name}` : `Pin to ${active.name}`}
    </button>
  );
}
