"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDown, Check, Sun, Moon, LayoutDashboard, Building2, ClipboardList, FileText, Landmark,
  Users, Building, Repeat, Clock, Target, CheckSquare, Calendar, Activity, LayoutGrid, ListChecks, HardHat,
} from "lucide-react";
import SidebarGlobalSearch from "./SidebarGlobalSearch";
import SidebarContactGroups from "./SidebarContactGroups";
import SidebarTenantLookup from "./SidebarTenantLookup";
import SidebarRecentlyViewed from "./SidebarRecentlyViewed";
import { hexToHue, hslToHex } from "@/lib/color";

const NAV_ORDER_KEY = "netLeaseCrm:navOrder";

export default function Sidebar() {
  const pathname = usePathname();
  const deals = useQuery(api.deals.list);
  const tasks = useQuery(api.tasks.list);
  const lists = useQuery(api.lists.getMasterLists);
  const tenantTypeMap = useQuery(api.tenantTypeAssignments.getMap);
  const workspaces = useQuery(api.workspaces.list);
  const activeWorkspace = useQuery(api.workspaces.getActive);
  const setActiveWorkspace = useMutation(api.workspaces.setActive);
  const [wsOpen, setWsOpen] = useState(false);
  const wsRef = useRef<HTMLDivElement>(null);
  const [isDark, setIsDark] = useState(false);

  // Reflects whatever's actually in effect on first render — an explicit
  // saved choice (same thing the beforeInteractive script in the root
  // layout already applied, before this ever runs) or, absent one, the
  // OS/browser's current prefers-color-scheme — so the toggle's icon
  // matches reality immediately instead of defaulting to light and
  // flipping a moment later.
  useEffect(() => {
    const stored = localStorage.getItem("netLeaseCrm:theme");
    if (stored === "dark" || stored === "light") setIsDark(stored === "dark");
    else setIsDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);

  function toggleTheme() {
    const next = isDark ? "light" : "dark";
    setIsDark(!isDark);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("netLeaseCrm:theme", next);
  }

  // Re-theme the whole dark sidebar toward the active workspace's color —
  // every sub-panel (search box, tag chips, tenant lookup) reads these same
  // two CSS variables, so overriding them here on the root recolors all of
  // it at once instead of touching each component.
  const sidebarStyle: React.CSSProperties & Record<string, string> = {
    background: "linear-gradient(165deg, var(--sidebar-bg), var(--sidebar-bg-2))",
    color: "var(--sidebar-text)",
  };
  if (activeWorkspace) {
    const hue = hexToHue(activeWorkspace.color);
    sidebarStyle["--sidebar-bg"] = hslToHex(hue, 68, 14);
    sidebarStyle["--sidebar-bg-2"] = hslToHex(hue, 68, 18);
  }

  useEffect(() => {
    if (!wsOpen) return;
    function onClickOutside(e: MouseEvent) {
      if (wsRef.current && !wsRef.current.contains(e.target as Node)) setWsOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [wsOpen]);

  const activePropertyCount = (deals ?? []).filter((d) => d.stage !== "Closed" && d.stage !== "Dead").length;
  const openTaskCount = (tasks ?? []).filter((t) => !t.done).length;
  // Surfaces the gap proactively instead of relying on remembering to go
  // check Manage Lists -> Tenants yourself — a brand-new tenant typed
  // somewhere else in the app has no Type/Subtype until someone sets one.
  const unclassifiedTenantCount = (lists?.tenants ?? []).filter((t) => !tenantTypeMap?.[t.toLowerCase()]?.type).length;

  const NAV = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/properties", label: "Properties", count: activePropertyCount, icon: Building2 },
    { href: "/listings", label: "Listings", icon: ClipboardList },
    { href: "/bovs", label: "BOVs/Proposals", icon: FileText },
    { href: "/pe-firms", label: "Private Equity Firm Prospecting", icon: Landmark },
    { href: "/contacts", label: "Contacts", icon: Users },
    { href: "/companies", label: "Companies", icon: Building },
    { href: "/exchanges", label: "Active 1031 Exchanges", icon: Repeat },
    { href: "/upcoming-exchanges", label: "Upcoming 1031 Exchanges", icon: Clock },
    { href: "/buyer-needs", label: "Buyer Needs", icon: Target },
    { href: "/developer-buyer-needs", label: "Developer Buyer Needs", icon: HardHat },
    { href: "/tasks", label: "Tasks", count: openTaskCount, icon: CheckSquare },
    { href: "/calendar", label: "Calendar", icon: Calendar },
    { href: "/daily-activity", label: "Daily Activity", icon: Activity },
    { href: "/workspaces", label: "Workspaces", icon: LayoutGrid },
    { href: "/manage-lists", label: "Manage Lists", count: unclassifiedTenantCount, icon: ListChecks },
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
      style={sidebarStyle}
    >
      <div
        className="flex items-start justify-between px-2 pb-4 mb-2"
        style={{ borderBottom: `1px solid ${activeWorkspace ? activeWorkspace.color : "var(--sidebar-border)"}` }}
      >
        <div className="text-lg font-semibold">
          Net Lease<span style={{ color: activeWorkspace ? activeWorkspace.color : "var(--accent-mint)" }}> · </span>CRM
          {activeWorkspace && (
            <span className="block text-xs font-normal mt-0.5" style={{ color: activeWorkspace.color }}>
              {activeWorkspace.name}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="shrink-0 flex items-center justify-center rounded-full"
          style={{ width: 28, height: 28, background: "rgba(255,255,255,0.08)", color: "var(--accent-mint)" }}
        >
          {isDark ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>

      <div className="relative mb-3 px-2" ref={wsRef}>
        <button
          className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-xs"
          style={{ background: "rgba(255,255,255,0.06)", color: "var(--sidebar-text-dim)" }}
          onClick={() => setWsOpen((v) => !v)}
        >
          <span className="flex items-center gap-1.5 truncate">
            {activeWorkspace && (
              <span style={{ width: 8, height: 8, borderRadius: 999, background: activeWorkspace.color, display: "inline-block", flexShrink: 0 }} />
            )}
            <span className="truncate">{activeWorkspace ? activeWorkspace.name : "All (no workspace)"}</span>
          </span>
          <ChevronDown size={13} className="shrink-0" />
        </button>
        {wsOpen && (
          <div
            className="absolute left-2 right-2 mt-1 rounded-md shadow-lg z-20 py-1 max-h-64 overflow-y-auto"
            style={{ background: "var(--sidebar-bg)", border: "1px solid var(--sidebar-border)" }}
          >
            <button
              className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-left"
              style={{ color: "var(--sidebar-text-dim)" }}
              onClick={() => { setActiveWorkspace({ workspaceId: undefined }); setWsOpen(false); }}
            >
              All (no workspace)
              {!activeWorkspace && <Check size={13} />}
            </button>
            {(workspaces ?? []).map((ws) => (
              <button
                key={ws._id}
                className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-left"
                style={{ color: "var(--sidebar-text-dim)" }}
                onClick={() => { setActiveWorkspace({ workspaceId: ws._id }); setWsOpen(false); }}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <span style={{ width: 8, height: 8, borderRadius: 999, background: ws.color, display: "inline-block", flexShrink: 0 }} />
                  <span className="truncate">{ws.name}</span>
                </span>
                {activeWorkspace?._id === ws._id && <Check size={13} />}
              </button>
            ))}
            <Link
              href="/workspaces"
              className="block px-3 py-1.5 text-xs mt-1"
              style={{ color: "var(--accent-mint)", borderTop: "1px solid var(--sidebar-border)" }}
              onClick={() => setWsOpen(false)}
            >
              Manage workspaces →
            </Link>
          </div>
        )}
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
                className="flex items-center justify-between gap-2 py-2 rounded-md text-sm transition"
                style={{
                  background: active ? "rgba(255,255,255,0.10)" : "transparent",
                  color: active ? "#fff" : "var(--sidebar-text-dim)",
                  fontWeight: active ? 600 : 400,
                  cursor: dragHref ? "grabbing" : "grab",
                  opacity: dragHref === item.href ? 0.4 : 1,
                  borderLeft: `3px solid ${active ? (activeWorkspace ? activeWorkspace.color : "var(--accent-mint)") : "transparent"}`,
                  paddingLeft: 9,
                  paddingRight: 12,
                }}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <item.icon size={15} style={{ flexShrink: 0, opacity: active ? 1 : 0.75 }} />
                  <span className="truncate">{item.label}</span>
                </span>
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
