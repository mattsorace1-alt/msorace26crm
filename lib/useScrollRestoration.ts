"use client";

import { useCallback, useRef } from "react";

// Restores a scrollable container's scroll position after it remounts —
// e.g. a detail popup (Contact/Company/Property) reached via a real route
// navigation from inside another popup (rule 11's withBack/BackLink):
// navigating away unmounts the whole segment, so coming back via
// router.back() mounts a brand-new DOM node that would otherwise always
// start at scrollTop 0, discarding wherever you'd scrolled to. Session-
// scoped (not localStorage) since this is "resume where I was a moment
// ago," not a long-term preference.
//
// A callback ref, not a plain ref + useLayoutEffect keyed on `key` — these
// detail views render a "Loading..." placeholder (no .detail-main at all)
// until their query resolves, so a layout effect keyed on `key` alone
// fires once too early (while the ref is still null, before the real
// content exists) and never re-runs once the real element mounts, since
// its dependency never changes. A callback ref restores at the exact
// moment the element is actually attached, regardless of how many
// earlier renders happened first.
export function useScrollRestoration<T extends HTMLElement>(key: string | undefined) {
  const cleanupRef = useRef<(() => void) | null>(null);

  return useCallback((el: T | null) => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    if (!el || !key) return;

    const storageKey = `scrollPos:${key}`;
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) el.scrollTop = Number(saved);
    } catch {}

    const persist = () => {
      try {
        sessionStorage.setItem(storageKey, String(el.scrollTop));
      } catch {}
    };
    el.addEventListener("scroll", persist, { passive: true });
    // Also persist when the element detaches (unmount), not just via the
    // scroll listener — a scroll immediately followed by a navigation can
    // detach this before the listener's last 'scroll' event is dispatched,
    // which would otherwise lose that final position. el.scrollTop is
    // still the real, in-place value at that point.
    cleanupRef.current = () => {
      persist();
      el.removeEventListener("scroll", persist);
    };
  }, [key]);
}
