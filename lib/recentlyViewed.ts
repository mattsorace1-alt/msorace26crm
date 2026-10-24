// Client-side only, localStorage-backed "recently viewed" list — no server
// involvement, so it's per-browser (matches the ask: quick jump-back into
// what you were just looking at, not a shared/synced record).
const KEY = "netLeaseCrm:recentlyViewed";
const MAX_ITEMS = 8;
const CHANGE_EVENT = "netLeaseCrm:recentlyViewedChanged";

export type RecentlyViewedItem = {
  id: string;
  kind: "contact" | "account" | "property";
  label: string;
  sub?: string;
  href: string;
  at: string;
};

export function getRecentlyViewed(): RecentlyViewedItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordVisit(item: Omit<RecentlyViewedItem, "at">) {
  if (typeof window === "undefined") return;
  const existing = getRecentlyViewed().filter((i) => i.id !== item.id);
  const next = [{ ...item, at: new Date().toISOString() }, ...existing].slice(0, MAX_ITEMS);
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// Drops entries whose underlying record no longer exists (deleted since it
// was last viewed) — otherwise the list keeps offering dead links.
export function pruneRecentlyViewed(existingIds: string[]) {
  if (typeof window === "undefined") return;
  const keep = new Set(existingIds);
  const current = getRecentlyViewed();
  const next = current.filter((i) => keep.has(i.id));
  if (next.length === current.length) return;
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function onRecentlyViewedChange(cb: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
