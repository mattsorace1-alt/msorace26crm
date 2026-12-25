"use client";

import { createPortal } from "react-dom";
import { useLayoutEffect, useState, RefObject } from "react";

// Renders dropdown content into document.body at a fixed position anchored
// to a trigger element, so it's never clipped by an ancestor's
// `overflow: hidden` (e.g. .crm-table-wrap's rounded-corner clipping).
export default function DropdownPortal({
  anchorRef,
  panelRef,
  open,
  children,
  minWidth,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  panelRef?: RefObject<HTMLDivElement | null>;
  open: boolean;
  children: React.ReactNode;
  minWidth?: number;
}) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number; openUpward: boolean } | null>(null);

  // Every dropdown-panel is capped at max-height: 240px (app/globals.css),
  // plus room for an optional search/header row above the option list —
  // this is a deliberately generous upper bound on how tall a panel can
  // ever render, used only to decide which way to open it.
  const PANEL_ESTIMATE = 290;

  useLayoutEffect(() => {
    if (!open) return;
    let raf = 0;
    function update() {
      const el = anchorRef.current;
      if (!el) {
        // The anchor's ref can commit a tick after this effect runs (seen
        // in production builds, not dev — dev's extra Strict Mode effect
        // pass papers over it). Retry on the next frame instead of giving
        // up silently, since the effect won't fire again on its own (its
        // deps don't change between this render and the one where the ref
        // is actually attached).
        raf = requestAnimationFrame(update);
        return;
      }
      const rect = el.getBoundingClientRect();
      const width = Math.max(rect.width, minWidth ?? 0);
      // Keep the panel on-screen horizontally if the anchor sits near the
      // right edge (e.g. last column of a wide table).
      const left = Math.min(rect.left, window.innerWidth - width - 8);
      // For a row near the bottom of the viewport (the last row of a
      // table especially), opening downward as always used to render the
      // panel mostly or entirely past window.innerHeight — a `position:
      // fixed` element isn't part of the scrollable page, so there was no
      // way to scroll it into view. Flip upward whenever there isn't
      // reasonably enough room below AND there's more room above than
      // below, the standard "smart" dropdown placement rule.
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUpward = spaceBelow < PANEL_ESTIMATE && spaceAbove > spaceBelow;
      setPos({
        top: openUpward ? rect.top - 4 : rect.bottom + 4,
        left: Math.max(8, left),
        width,
        openUpward,
      });
    }
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open, anchorRef, minWidth]);

  if (!open || !pos || typeof document === "undefined") return null;

  return createPortal(
    // React bubbles portal events through the *React* tree, not the DOM
    // tree — a click in here would otherwise reach ancestors like a table
    // row's onClick (e.g. row-click-to-navigate) even though this div isn't
    // a DOM descendant of the row at all. Stop it here, once, for everyone.
    <div
      ref={panelRef}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        width: pos.width,
        zIndex: 1000,
        // Grows upward from the anchor's top edge instead of downward from
        // its bottom — translateY(-100%) shifts it by its own (actual,
        // unknown-in-advance) rendered height, so this works regardless of
        // how many options the panel ends up showing.
        transform: pos.openUpward ? "translateY(-100%)" : undefined,
      }}
    >
      {children}
    </div>,
    document.body
  );
}
