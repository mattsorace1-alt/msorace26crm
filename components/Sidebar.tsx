"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useEffect, useState } from "react";
import SidebarGlobalSearch from "./SidebarGlobalSearch";
import SidebarContactGroups from "./SidebarContactGroups";
import SidebarTenantLookup from "./SidebarTenantLookup";
import SidebarRecentlyViewed from "./SidebarRecentlyViewed";

const NAV_ORDER_KEY = "netLeaseCrm:navOrder";

export default function Sidebar() {
  const pathname = usePathname();
  const deals = useQuery(api.deals.list);
  const tasks = useQuery(api.tasks.list);

  const activePropertyCount = (deals ?? []).filter((d) => d.stage !== "Closed" && d.stage !== "Dead").length;
  const openTaskCount = (tasks ?? []).filter((t) => !t.done).length;

  const NAV = [
    { href: "/", label: "Dashboard" },
    { href: "/ask", label: "Ask" },
    { href: "/properties", label: "Properties", count: activePropertyCount },
    { href: "/listings", label: "Listings" },
    { href: "/bovs", label: "BOVs/Proposals" },
    { href: "/pe-firms", label: "Private Equity Firm Prospecting" },
    { href: "/contacts", label: "Contacts" },
    { href: "/companies", label: "Companies" },
    { href: "/exchanges", label: "Active 1031 Exchanges" },
    { href: "/upcoming-exchanges", label: "Upcoming 1031 Exchanges" },
    { href: "/buyer-needs", label: "Buyer Needs" },
    { href: "/tasks", label: "Tasks", count: openTaskCount },
    { href: "/calendar", label: "Calendar" },
    { href: "/daily-activity", label: "Daily Activity" },
    { href: "/manage-lists", label: "Manage Lists" },
  ];

  const [order, setOrder] = useState<string[]>(NAV.map((n) => n.href));
  const [dragHref, setDragHref] = useState<string | null>(null);
  const [dragOverHref, setDragOverHref] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved: string[] = JSON.parse(localStorage.getItem(NAV_ORDER_KEY) || "null");
      if (Array.isArray(saved)) {
        const known = new Set(NAV.map((n) => n.href));
        // Keep the saved order for hrefs that still exist, then append any
        // new nav items (e.g. added in an app update) that aren't in it yet.
        const merged = [...saved.filter((h) => known.has(h)), ...NAV.map((n) => n.href).filter((h) => !saved.includes(h))];
        setOrder(merged);
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function reorder(dragged: string, target: string) {
    if (dragged === target) return;
    setOrder((prev) => {
      const next = prev.filter((h) => h !== dragged);
      const targetIndex = next.indexOf(target);
      next.splice(targetIndex, 0, dragged);
      localStorage.setItem(NAV_ORDER_KEY, JSON.stringify(next));
      return next;
    });
  }

  const byHref = new Map(NAV.map((item) => [item.href, item]));
  const orderedNav = order.map((href) => byHref.get(href)).filter((item): item is typeof NAV[number] => !!item);

  return (
    <aside
      className="w-64 shrink-0 flex flex-col p-4 overflow-y-auto overflow-x-hidden"
      style={{ background: "var(--sidebar-bg)", color: "var(--sidebar-text)" }}
    >
      <div
        className="text-lg font-semibold px-2 pb-4 mb-2"
        style={{ borderBottom: "1px solid var(--sidebar-border)" }}
      >
        Net Lease<span style={{ color: "var(--accent-mint)" }}> · </span>CRM
      </div>
      <SidebarGlobalSearch />
      <nav className="flex flex-col gap-0.5">
        {orderedNav.map((item) => {
          const active = pathname === item.href;
          return (
            <div
              key={item.href}
              draggable
              onDragStart={() => setDragHref(item.href)}
              onDragOver={(e) => { e.preventDefault(); setDragOverHref(item.href); }}
              onDragLeave={() => setDragOverHref((h) => (h === item.href ? null : h))}
              onDrop={(e) => {
                e.preventDefault();
                if (dragHref) reorder(dragHref, item.href);
                setDragHref(null);
                setDragOverHref(null);
              }}
              onDragEnd={() => { setDragHref(null); setDragOverHref(null); }}
              style={{
                borderTop: dragOverHref === item.href && dragHref !== item.href ? "2px solid var(--accent-mint)" : "2px solid transparent",
              }}
            >
              <Link
                href={item.href}
                className="flex items-center justify-between px-3 py-2 rounded-md text-sm transition"
                style={{
                  background: active ? "rgba(255,255,255,0.10)" : "transparent",
                  color: active ? "#fff" : "var(--sidebar-text-dim)",
                  fontWeight: active ? 600 : 400,
                  cursor: dragHref ? "grabbing" : "grab",
                  opacity: dragHref === item.href ? 0.4 : 1,
                }}
              >
                <span>{item.label}</span>
                {typeof item.count === "number" && item.count > 0 && (
                  <span
                    className="text-[10px] font-bold rounded-full px-1.5 py-0.5 ml-2"
                    style={{ background: "var(--accent-mint)", color: "#0B3B37" }}
                  >
                    {item.count}
                  </span>
                )}
              </Link>
            </div>
          );
        })}
      </nav>
      <SidebarRecentlyViewed />
      <SidebarContactGroups />
      <SidebarTenantLookup />
    </aside>
  );
}
