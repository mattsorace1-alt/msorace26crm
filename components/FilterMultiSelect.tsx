"use client";

import { useEffect, useRef, useState } from "react";

// Searchable multi-select filter (Dashboard Stage/Type/Subtype/Tenant
// filters all share this one component). Empty selection = no filter
// applied (shows everything).
export default function FilterMultiSelect({
  label,
  values,
  options,
  onChange,
}: {
  label: string;
  values: string[];
  options: string[];
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function toggle(opt: string) {
    onChange(values.includes(opt) ? values.filter((v) => v !== opt) : [...values, opt]);
  }

  const q = search.trim().toLowerCase();
  const filtered = q ? options.filter((o) => o.toLowerCase().includes(q)) : options;

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        className="btn-secondary flex items-center gap-1.5"
        onClick={() => setOpen((o) => !o)}
      >
        {label}
        {values.length > 0 && (
          <span className="text-[10px] font-bold rounded-full px-1.5" style={{ background: "var(--accent)", color: "#fff" }}>
            {values.length}
          </span>
        )}
      </button>
      {open && (
        <div className="dropdown-panel w-64">
          <div className="p-1.5 border-b flex gap-2" style={{ borderColor: "var(--border-soft)" }}>
            <input
              autoFocus
              className="input"
              style={{ padding: "6px 8px", fontSize: "12.5px" }}
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
            />
            {values.length > 0 && (
              <button className="btn-text text-xs whitespace-nowrap" onClick={() => onChange([])}>Clear</button>
            )}
          </div>
          {filtered.map((opt) => (
            <label key={opt} className="dropdown-option flex items-center gap-2">
              <input type="checkbox" checked={values.includes(opt)} onChange={() => toggle(opt)} />
              {opt}
            </label>
          ))}
          {filtered.length === 0 && <div className="dropdown-option text-slate-400">No matches.</div>}
        </div>
      )}
    </div>
  );
}
