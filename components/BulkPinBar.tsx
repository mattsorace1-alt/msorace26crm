"use client";

import { useRef, useState, useEffect } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import DropdownPortal from "./DropdownPortal";

// Appears above a table once one or more rows are checked — pins the
// whole selection to a chosen workspace in one shot via pinMany (a set
// union, so it's safe to run even when some of the selection is already
// pinned), rather than making the user open each record individually.
export default function BulkPinBar({
  kind,
  selectedIds,
  onDone,
}: {
  kind: "contact" | "account" | "deal";
  selectedIds: string[];
  onDone: () => void;
}) {
  const workspaces = useQuery(api.workspaces.list);
  const pinMany = useMutation(api.workspaces.pinMany);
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

  if (selectedIds.length === 0) return null;

  async function pinTo(workspaceId: Id<"workspaces">) {
    await pinMany({ id: workspaceId, kind, recordIds: selectedIds });
    setOpen(false);
    onDone();
  }

  return (
    <div className="panel p-2 mb-3 flex items-center justify-between" style={{ background: "var(--panel-2)" }}>
      <div className="text-sm font-medium pl-2">{selectedIds.length} selected</div>
      <div className="flex items-center gap-2">
        <div className="relative inline-block" ref={wrapRef}>
          <button type="button" className="btn-secondary" onClick={() => setOpen((o) => !o)}>
            Pin to workspace
          </button>
          <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={open} minWidth={220}>
            <div className="dropdown-panel" style={{ width: "100%", position: "static", margin: 0 }}>
              {(workspaces ?? []).length === 0 && <div className="dropdown-option text-slate-400">No workspaces yet.</div>}
              {(workspaces ?? []).map((ws) => (
                <div key={ws._id} className="dropdown-option flex items-center gap-2" onMouseDown={() => pinTo(ws._id)}>
                  <span style={{ width: 6, height: 6, borderRadius: 999, background: ws.color, display: "inline-block" }} />
                  {ws.name}
                </div>
              ))}
            </div>
          </DropdownPortal>
        </div>
        <button className="btn-text text-xs" onClick={onDone}>Clear selection</button>
      </div>
    </div>
  );
}
