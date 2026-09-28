"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Link from "next/link";
import { useState } from "react";
import { DEFAULT_TAGS } from "@/lib/constants";
import { useMasterList } from "@/lib/useMasterList";

export default function SidebarContactGroups() {
  const contacts = useQuery(api.contacts.list);
  const tagOptions = useMasterList("tags", DEFAULT_TAGS);
  const [selected, setSelected] = useState<string[]>([]);

  function toggle(tag: string) {
    setSelected((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  }
  const matching = selected.length
    ? (contacts ?? []).filter((c) => (c.tags ?? []).some((t: string) => selected.includes(t)))
    : [];

  return (
    <div className="sidebar-tags">
      <div className="sidebar-tags-head">
        <span>Contact Groups</span>
        {selected.length > 0 && (
          <button type="button" className="sidebar-tags-clear" onClick={() => setSelected([])}>Clear</button>
        )}
      </div>
      <div className="sidebar-tags-grid">
        {tagOptions.map((tag) => (
          <button
            key={tag}
            type="button"
            className={`sidebar-tag-chip${selected.includes(tag) ? " active" : ""}`}
            onClick={() => toggle(tag)}
          >
            {tag}
          </button>
        ))}
      </div>
      {selected.length > 0 && (
        <div className="sidebar-tags-results">
          {matching.length === 0 && <div className="sidebar-empty">No contacts in the selected group(s).</div>}
          {matching.map((c) => (
            <Link key={c._id} href={`/contacts/${c._id}`}>{c.name}</Link>
          ))}
        </div>
      )}
    </div>
  );
}
