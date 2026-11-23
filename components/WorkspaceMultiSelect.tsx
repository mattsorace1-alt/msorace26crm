"use client";

import { useRef, useState, useEffect } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import DropdownPortal from "./DropdownPortal";

// PinToWorkspace is a single-click shortcut scoped to whichever workspace
// is currently active. This is the full picture: every workspace this
// record is pinned to, with any number toggleable regardless of which
// one (if any) is active right now — the CRM's own rule-based matching
// keeps working underneath this exactly as before, this only controls
// the explicit pinned membership layer.
export default function WorkspaceMultiSelect({
  kind,
  recordId,
}: {
  kind: "contact" | "account" | "deal";
  recordId: string;
}) {
  const workspaces = useQuery(api.workspaces.list);
  const togglePin = useMutation(api.workspaces.togglePin);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  if (!workspaces || workspaces.length === 0) return null;

  const pinnedField = kind === "contact" ? "pinnedContactIds" : kind === "account" ? "pinnedAccountIds" : "pinnedDealIds";
  const pinnedIn = workspaces.filter((ws) => (ws[pinnedField] as string[]).includes(recordId));

  return (
    <div className="relative inline-block" ref={wrapRef}>
      <button
        type="button"
        className={pinnedIn.length > 0 ? "pill pill-blue" : "pill pill-slate"}
        style={{ border: "none", cursor: "pointer", fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 6 }}
        onClick={() => setOpen((o) => !o)}
        title="Workspaces this record is pinned to"
      >
        {pinnedIn.length === 0 ? (
          "Workspaces"
        ) : (
          <>
            {pinnedIn.map((ws) => (
              <span key={ws._id} style={{ width: 6, height: 6, borderRadius: 999, background: ws.color, display: "inline-block" }} />
            ))}
            {pinnedIn.length === 1 ? pinnedIn[0].name : `${pinnedIn.length} workspaces`}
          </>
        )}
      </button>
      <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={open} minWidth={220}>
        <div className="dropdown-panel" style={{ width: "100%", position: "static", margin: 0 }}>
          {workspaces.map((ws) => {
            const checked = (ws[pinnedField] as string[]).includes(recordId);
            return (
              <label key={ws._id} className="dropdown-option flex items-center gap-2" style={{ cursor: "pointer" }}>
                <input type="checkbox" checked={checked} onChange={() => togglePin({ id: ws._id, kind, recordId })} />
                <span style={{ width: 6, height: 6, borderRadius: 999, background: ws.color, display: "inline-block" }} />
                {ws.name}
              </label>
            );
          })}
        </div>
      </DropdownPortal>
    </div>
  );
}
