"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { getRecentlyViewed, onRecentlyViewedChange, pruneRecentlyViewed, RecentlyViewedItem } from "@/lib/recentlyViewed";
import { Clock } from "lucide-react";

export default function SidebarRecentlyViewed() {
  const [items, setItems] = useState<RecentlyViewedItem[]>([]);

  useEffect(() => {
    setItems(getRecentlyViewed());
    return onRecentlyViewedChange(() => setItems(getRecentlyViewed()));
  }, []);

  // This list is localStorage-backed, so it outlives the records it points
  // at — drop any whose record has since been deleted rather than showing
  // a dead link.
  const stillExist = useQuery(api.search.existingIds, items.length ? { ids: items.map((i) => i.id) } : "skip");
  useEffect(() => {
    if (stillExist) pruneRecentlyViewed(stillExist);
  }, [stillExist]);

  if (items.length === 0) return null;

  return (
    <div className="mt-4 pt-4" style={{ borderTop: "1px solid var(--sidebar-border)" }}>
      <div className="flex items-center gap-1.5 px-2 mb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--sidebar-text-dim)" }}>
        <Clock size={12} /> Recently viewed
      </div>
      <div className="flex flex-col gap-0.5">
        {items.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className="px-3 py-1.5 rounded-md text-sm truncate transition"
            style={{ color: "var(--sidebar-text-dim)" }}
            title={item.label}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
