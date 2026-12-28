"use client";

import { ReactNode } from "react";
import { X } from "lucide-react";
import { useScrollRestoration } from "@/lib/useScrollRestoration";

// Header (title + close) is pinned outside the scrolling body — on a tall
// form/detail modal, closing never requires scrolling to find a button.
export default function Modal({
  open,
  onClose,
  title,
  children,
  wide = false,
  xl = false,
  scrollKey,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
  xl?: boolean;
  // Pass a stable per-record key (e.g. `property-edit:${id}`) to remember
  // this modal's scroll position across a remount — e.g. reached via a
  // real route navigation (rule 11's withBack) that unmounts and remounts
  // it, which would otherwise always reopen at the top. Omit for modals
  // that should always start fresh (Add/Create forms).
  scrollKey?: string;
}) {
  const bodyRef = useScrollRestoration<HTMLDivElement>(scrollKey);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: "rgba(15,33,53,0.3)", backdropFilter: "blur(2px)", WebkitBackdropFilter: "blur(2px)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`rounded-xl w-full flex flex-col ${xl ? "max-w-5xl" : wide ? "max-w-3xl" : "max-w-lg"} ${xl ? "max-h-[92vh]" : "max-h-[85vh]"}`}
        style={{ background: "var(--panel)", boxShadow: "0 24px 60px rgba(15,33,53,0.28)" }}
      >
        <div
          className="flex items-center justify-between px-6 pt-6 pb-4 flex-shrink-0"
          style={{ borderBottom: "1px solid var(--border-soft)" }}
        >
          <h2 className="text-lg font-semibold" style={{ color: "var(--text)" }}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5"
            style={{ color: "var(--text-dim)" }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--panel-2)"; e.currentTarget.style.color = "var(--text)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text-dim)"; }}
          >
            <X size={18} />
          </button>
        </div>
        <div ref={bodyRef} className="overflow-y-auto overflow-x-hidden px-6 py-4" style={{ flex: 1, minHeight: 0 }}>
          {children}
        </div>
      </div>
    </div>
  );
}
