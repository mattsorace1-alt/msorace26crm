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
export function useColumnWidths(key: string, weights: number[]) {
  const storageKey = `netLeaseCrm:colWidths:${key}`;
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const defaultPercents = weights.map((w) => (w / total) * 100);

  const [customPx, setCustomPx] = useState<number[] | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
      if (Array.isArray(saved) && saved.length === weights.length) setCustomPx(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function startResize(index: number, startX: number, allWidths: number[]) {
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

  const customSum = customPx ? customPx.reduce((a, b) => a + b, 0) || 1 : 0;
  const colWidths = customPx ? customPx.map((w) => (w / customSum) * 100) : defaultPercents;
  const widthUnit = "%";
  const tableWidthStyle: CSSProperties = { width: "100%" };

  return { colWidths, widthUnit, tableWidthStyle, startResize, wrapRef };
}
