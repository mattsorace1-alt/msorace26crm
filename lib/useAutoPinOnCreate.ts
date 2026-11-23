"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

// A workspace is a saved filter, not a field on the record — a contact
// created while one is active wouldn't show up in it unless it happened to
// match the rule, or got pinned by hand afterward. This closes that gap:
// call autoPin right after creating a contact/account/deal/task, from
// wherever that creation happens (the main Contacts/Properties/Companies
// pages, any of the inline quick-add popups elsewhere, or a site flagged
// on the Dashboard map), and it's pinned to whichever workspace is
// currently active — the exact same pinned-list the manual "Pin to
// Workspace" button writes to. A no-op when none is active.
export function useAutoPinOnCreate() {
  const active = useQuery(api.workspaces.getActive);
  const togglePin = useMutation(api.workspaces.togglePin);

  return function autoPin(kind: "contact" | "account" | "deal" | "task", recordId: string) {
    if (!active) return;
    togglePin({ id: active._id, kind, recordId });
  };
}
