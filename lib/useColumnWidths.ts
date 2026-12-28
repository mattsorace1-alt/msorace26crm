"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

// Column widths are always percentages of some weight set (defaults, or a
// user's dragged widths once customized) — so the table always spans
// exactly 100% of its container and every column is visible without ever
// needing to scroll sideways, no matter how a column gets resized.
//
// Dragging a handle works in px deltas for a natural 1:1 feel (seeded from
// the actually-rendered widths on the first drag so nothing jumps), but
// the result is immediately re-normalized to percentages of that same
// total — so widening one column proportionally narrows the others
// instead of ever pushing the table wider than its wrapper.
//
// `fixedPx` (optional) carves specific column indices out of that whole
// system — a column like "Last Contacted" whose content (a short date, or
// "—") is always roughly the same size shouldn't stretch, shrink, or be
// draggable at all; it should just sit at one constant pixel width no
// matter the window size or what's happened to every other column. Each
// fixed column's pixel width is converted live to a percentage of the
// table's actual rendered width (via ResizeObserver, since the table
// itself is always 100% of its wrapper) so it still renders as an exact,
// unchanging pixel size; every other column then splits whatever
// percentage is left over, in the same relative proportions the weights
// (or a user's drags) already gave them.
export function useColumnWidths(key: string, weights: number[], fixedPx?: Record<number, number>) {
  const storageKey = `netLeaseCrm:colWidths:${key}`;
  const fixed = fixedPx ?? {};
  const fixedIndices = Object.keys(fixed).map(Number);

  const [customPx, setCustomPx] = useState<number[] | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  // A reasonable guess before the first real measurement — avoids a
  // flash of an oversized fixed column on first paint. Immediately
  // corrected once the wrapper actually renders.
  const [tableWidth, setTableWidth] = useState(1000);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (Array.isArray(saved) && saved.length === weights.length) setCustomPx(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || fixedIndices.length === 0) return;
    const measure = () => setTableWidth(el.getBoundingClientRect().width || 1000);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fixedIndices.length]);

  // Remembers this list's own scroll position across a remount — e.g.
  // opening a row's detail view (an intercepted route, per rule 11)
  // unmounts this whole list page behind it, so coming back via
  // router.back() mounts a brand-new wrapper that would otherwise always
  // reopen scrolled to the top (or, observed in practice, wherever the
  // browser's own post-navigation focus/scroll handling happens to land —
  // which can be the very bottom of a long table). Safe as a plain
  // useEffect (not a callback ref, unlike useScrollRestoration) because
  // this wrapper renders unconditionally from the page's first paint, with
  // no loading-state gate hiding it the way a detail popup has.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const scrollKey = `scrollPos:list:${key}`;
    try {
      const saved = sessionStorage.getItem(scrollKey);
      if (saved) el.scrollTop = Number(saved);
    } catch {}
    const persist = () => {
      try {
        sessionStorage.setItem(scrollKey, String(el.scrollTop));
      } catch {}
    };
    el.addEventListener("scroll", persist, { passive: true });
    return () => {
      persist();
      el.removeEventListener("scroll", persist);
    };
  }, [key]);

  function startResize(index: number, startX: number, allWidths: number[]) {
    if (fixed[index] != null) return; // fixed columns never participate in dragging
    const base = customPx ?? allWidths;
    function onMove(e: MouseEvent) {
      const next = [...base];
      next[index] = Math.max(60, base[index] + (e.clientX - startX));
      setCustomPx(next);
    }
    function onUp() {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      setCustomPx((prev) => {
        if (prev) localStorage.setItem(storageKey, JSON.stringify(prev));
        return prev;
      });
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  // Each fixed column's exact-px share of the table, as a live percentage.
  let fixedPercentSum = 0;
  const fixedPercents: Record<number, number> = {};
  for (const i of fixedIndices) {
    const pct = (fixed[i] / tableWidth) * 100;
    fixedPercents[i] = pct;
    fixedPercentSum += pct;
  }
  const remainingPercent = Math.max(0, 100 - fixedPercentSum);

  // Either the user's dragged widths or the default weights — whichever
  // is driving the non-fixed columns' relative proportions — with any
  // fixed-column entry zeroed out so it can't skew that split (its own
  // width always comes from fixedPercents instead, never from here).
  const base = customPx ?? weights;
  const nonFixedBase = base.map((w, i) => (fixed[i] != null ? 0 : w));
  const nonFixedTotal = nonFixedBase.reduce((a, b) => a + b, 0) || 1;

  const colWidths = weights.map((_, i) =>
    fixed[i] != null ? fixedPercents[i] : (nonFixedBase[i] / nonFixedTotal) * remainingPercent
  );
  const widthUnit = "%";
  const tableWidthStyle: CSSProperties = { width: "100%" };

  return { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef };
}
