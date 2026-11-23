"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Link from "next/link";
import { useState } from "react";
import { useDebouncedValue } from "@/lib/useDebouncedValue";
import { dealTitle } from "@/lib/dealDisplay";

export default function SidebarTenantLookup() {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 250);
  const q = debounced.trim();
  const active = q.length >= 1;

  const propertiesRes = useQuery(api.search.searchProperties, active ? { keyword: q, limit: 15 } : "skip");
  const contactsRes = useQuery(api.search.searchContacts, active ? { keyword: q, limit: 8 } : "skip");

  const properties = propertiesRes?.results ?? [];
  const contacts = contactsRes?.results ?? [];

  return (
    <div className="sidebar-tenants">
      <div className="sidebar-tags-head"><span>Tenants</span></div>
      <input
        className="sidebar-tenant-input"
        autoComplete="off"
        placeholder="Type a tenant…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!active ? (
        <div className="sidebar-empty">Type a tenant to see every property, BOV, and note mentioning them.</div>
      ) : properties.length === 0 && contacts.length === 0 ? (
        <div className="sidebar-empty">No matches.</div>
      ) : (
        <div className="sidebar-tenant-results">
          {properties.map((d: any) => (
            <Link key={d._id} className="tenant-result-item" href={`/properties?edit=${d._id}`}>
              <div className="n">{dealTitle(d)} - {d.address}</div>
              <div className="l">{d.stage || "Property"}</div>
            </Link>
          ))}
          {contacts.map((c: any) => (
            <Link key={c._id} className="tenant-result-item" href={`/contacts/${c._id}`}>
              <div className="n">{c.name}</div>
              <div className="l">Contact / note match</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
