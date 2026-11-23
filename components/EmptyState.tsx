"use client";

import { Inbox } from "lucide-react";
import type { ComponentType } from "react";

// A table's empty-state row used to be a single line of gray text — easy
// to mistake for something broken rather than "nothing here yet." This
// gives every main list table the same small icon + message treatment so
// an empty table reads as an intentional, friendly state.
export default function EmptyState({
  icon: Icon = Inbox,
  message,
}: {
  icon?: ComponentType<{ size?: number; style?: React.CSSProperties }>;
  message: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-3">
      <Icon size={22} style={{ color: "var(--text-dimmer)" }} />
      <div className="text-sm" style={{ color: "var(--text-dim)" }}>{message}</div>
    </div>
  );
}
