"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { dealTitle } from "@/lib/dealDisplay";

export default function SidebarGlobalSearch() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const debounced = useDebouncedValue(query, 250);
  const q = debounced.trim();
  const active = q.length >= 2;

  const contactsRes = useQuery(api.search.searchContacts, active ? { keyword: q, limit: 5 } : "skip");
  const accountsRes = useQuery(api.search.searchAccounts, active ? { keyword: q, limit: 5 } : "skip");
  const propertiesRes = useQuery(api.search.searchProperties, active ? { keyword: q, limit: 5 } : "skip");
  const buyerNeedsRes = useQuery(api.search.searchBuyerNeeds, active ? { keyword: q, limit: 5 } : "skip");
  const upcomingRes = useQuery(api.search.searchUpcomingExchanges, active ? { keyword: q, limit: 5 } : "skip");
  const exchangesRes = useQuery(api.search.searchExchanges, active ? { keyword: q, limit: 5 } : "skip");
  const bovsRes = useQuery(api.search.searchBovs, active ? { keyword: q, limit: 5 } : "skip");
  const tasksRes = useQuery(api.search.searchTasks, active ? { keyword: q, limit: 5 } : "skip");

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const groups: { label: string; rows: any[]; href: (r: any) => string; render: (r: any) => { title: string; sub?: string } }[] = [
    { label: "Properties", rows: propertiesRes?.results ?? [], href: (r) => `/properties?edit=${r._id}`, render: (r) => ({ title: `${dealTitle(r)} - ${r.address || ""}`, sub: r.stage }) },
    { label: "Contacts", rows: contactsRes?.results ?? [], href: (r) => `/contacts/${r._id}`, render: (r) => ({ title: r.name, sub: r.companyName }) },
    { label: "Accounts", rows: accountsRes?.results ?? [], href: (r) => `/companies/${r._id}`, render: (r) => ({ title: r.name, sub: r.city }) },
    { label: "Buyer Needs", rows: buyerNeedsRes?.results ?? [], href: () => `/buyer-needs`, render: (r) => ({ title: r.contactName || "Buyer need", sub: r.buyerNeedText }) },
    { label: "Active 1031 Exchanges", rows: exchangesRes?.results ?? [], href: () => `/exchanges`, render: (r) => ({ title: r.contactName || "Active exchange", sub: r.relinquishedProperty }) },
    { label: "Upcoming 1031 Exchanges", rows: upcomingRes?.results ?? [], href: () => `/upcoming-exchanges`, render: (r) => ({ title: r.contactName || "Upcoming exchange", sub: r.property }) },
    { label: "BOVs/Proposals", rows: bovsRes?.results ?? [], href: (r) => `/properties?edit=${r.dealId}`, render: (r) => ({ title: r.propertyLabel || "BOV", sub: r.contactName }) },
    { label: "Tasks", rows: tasksRes?.results ?? [], href: () => `/tasks`, render: (r) => ({ title: r.desc, sub: r.due ? `Due ${r.due}` : undefined }) },
  ];
  const totalResults = groups.reduce((sum, g) => sum + g.rows.length, 0);

  function go(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <div className="global-search-wrap" ref={wrapRef}>
      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => { if (query.trim()) setOpen(true); }}
        autoComplete="off"
        placeholder="Search everything…"
      />
      {open && query.trim() && (
        <div className="global-search-results show">
          {!active && <div className="gs-empty">Keep typing…</div>}
          {active && totalResults === 0 && <div className="gs-empty">No matches</div>}
          {active && groups.filter((g) => g.rows.length > 0).map((g) => (
            <div key={g.label}>
              <div className="gs-section-label">{g.label}</div>
              {g.rows.map((r) => {
                const { title, sub } = g.render(r);
                return (
                  <div key={r._id} className="gs-item" onMouseDown={() => go(g.href(r))}>
                    <div className="gs-item-title">{title}</div>
                    {sub && <div className="gs-item-sub">{sub}</div>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
