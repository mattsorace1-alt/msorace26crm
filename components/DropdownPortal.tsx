"use client";

import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState, RefObject } from "react";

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
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  // Not every caller passes its own panelRef (it's optional, used by some
  // for outside-click detection) — this one is always assigned, so
  // measuring the panel's real rendered height below never depends on
  // whether the caller happened to supply one.
  const internalPanelRef = useRef<HTMLDivElement | null>(null);
  const effectivePanelRef = panelRef ?? internalPanelRef;
  // Latest `place` so the mount-correction effect below (declared outside
  // this effect, so it isn't torn down/recreated by it) can always invoke
  // the current pass's version of it.
  const placeRef = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    if (!open) return;
    let raf = 0;
    let cancelled = false;

    function place() {
      const el = anchorRef.current;
      if (!el) {
        // The anchor's ref can commit a tick after this effect runs (seen
        // in production builds, not dev — dev's extra Strict Mode effect
        // pass papers over it). Retry on the next frame instead of giving
        // up silently, since the effect won't fire again on its own (its
        // deps don't change between this render and the one where the ref
        // is actually attached).
        raf = requestAnimationFrame(place);
        return;
      }
      const rect = el.getBoundingClientRect();
      const width = Math.max(rect.width, minWidth ?? 0);
      // Keep the panel on-screen horizontally if the anchor sits near the
      // right edge (e.g. last column of a wide table).
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));

      // The panel doesn't exist in the DOM yet on the very first call (pos
      // is still null), so its real height is unknown — every
      // dropdown-panel is CSS-capped at max-height: 240px, plus a little
      // for an optional search/header row above the option list, so that
      // bound stands in just to decide which way to open it. A follow-up
      // call (scheduled below, and on every later scroll/resize) re-runs
      // this with the panel already mounted and measures its actual
      // height, correcting the estimate into an exact position.
      const ESTIMATE = 290;
      const measured = effectivePanelRef.current?.getBoundingClientRect().height;
      const panelHeight = measured ?? ESTIMATE;

      // For a row near the bottom of the viewport (the last row of a
      // table especially), opening downward as always used to render the
      // panel mostly or entirely past window.innerHeight — a `position:
      // fixed` element isn't part of the scrollable page, so there was no
      // way to scroll it into view. Flip upward whenever there isn't
      // reasonably enough room below AND there's more room above than
      // below, the standard "smart" dropdown placement rule.
      const margin = 8;
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const openUpward = panelHeight > spaceBelow && spaceAbove > spaceBelow;
      // Whichever side was chosen, it can still be shorter than the panel
      // wants to be (a short window, or a very long option list) — e.g. a
      // row sitting mid-screen in a short window can have too little room
      // both above AND below. Rather than trust panelHeight to always
      // fit, cap the rendered panel's own height to whatever room that
      // side actually has, with overflow-y: auto (set below) doing the
      // rest — the one hard guarantee that it never crosses either edge,
      // independent of whether the estimate above was accurate.
      const available = Math.max(80, openUpward ? spaceAbove : spaceBelow);
      const top = openUpward
        ? Math.max(margin, rect.top - 4 - Math.min(panelHeight, available))
        : rect.bottom + 4;

      if (!cancelled) setPos({ top, left, width, maxHeight: available });
    }

    placeRef.current = place;
    place();
    // Belt-and-suspenders follow-up pass in case the mount-correction
    // effect below doesn't fire first (e.g. the panel was already mounted
    // and only its content changed) — by the next animation frame, React
    // has committed the portal, so effectivePanelRef has its real height.
    raf = requestAnimationFrame(place);

    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, anchorRef, minWidth, effectivePanelRef]);

  // The very first placement above has to guess the panel's height with
  // ESTIMATE, since nothing has rendered into effectivePanelRef yet at
  // that point — there's no DOM node to measure. The instant `pos` flips
  // from null to non-null, the panel has just mounted with its real
  // content for the first time (e.g. a one-item "+ New X" list, much
  // shorter than ESTIMATE) — react to that right away rather than only
  // the follow-up rAF above, which in practice doesn't reliably land
  // before the user notices the panel in the wrong spot. Keyed on `pos !==
  // null` (a stable boolean), not `pos` itself, so this never re-fires on
  // every later reposition and can't loop.
  const hasPos = pos !== null;
  useLayoutEffect(() => {
    if (hasPos) placeRef.current();
  }, [hasPos]);

  if (!open || !pos || typeof document === "undefined") return null;

  return createPortal(
    // React bubbles portal events through the *React* tree, not the DOM
    // tree — a click in here would otherwise reach ancestors like a table
    // row's onClick (e.g. row-click-to-navigate) even though this div isn't
    // a DOM descendant of the row at all. Stop it here, once, for everyone.
    <div
      ref={effectivePanelRef}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        width: pos.width,
        zIndex: 1000,
        // Hard backstop regardless of the above/below decision or how
        // accurate the pre-measurement estimate was — the one thing that
        // actually guarantees this never renders past either viewport
        // edge. Each child already sets its own max-height (e.g.
        // .dropdown-panel's 240px) for the option list specifically; this
        // is the outer, viewport-aware limit around that.
        maxHeight: pos.maxHeight,
        overflowY: "auto",
      }}
    >
      {children}
    </div>,
    document.body
  );
}
