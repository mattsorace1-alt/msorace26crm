"use client";

import { useState, useRef, useEffect } from "react";
import { useDropdownNav } from "@/lib/useDropdownNav";
import DropdownPortal from "./DropdownPortal";

export type ComboItem = { id: string; name: string; sub?: string };

export default function EntityCombobox({
  items,
  value,
  onSelect,
  onCreateNew,
  placeholder,
  createLabel = "value",
  allowCreate = true,
}: {
  items: ComboItem[];
  value: string | null;
  onSelect: (id: string) => void;
  onCreateNew?: (query: string) => void;
  placeholder: string;
  createLabel?: string;
  allowCreate?: boolean;
}) {
  const selected = items.find((i) => i.id === value);
  const [query, setQuery] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(selected?.name ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const matches = query ? items.filter((i) => i.name.toLowerCase().includes(query.toLowerCase())) : items;
  // "+ New X" is pinned first so it's always reachable without scrolling
  // past however many existing records there are.
  const rows: Array<{ kind: "item"; item: ComboItem } | { kind: "create" }> = [
    ...(allowCreate && onCreateNew ? [{ kind: "create" as const }] : []),
    ...matches.map((item) => ({ kind: "item" as const, item })),
  ];

  function select(row: (typeof rows)[number]) {
    if (row.kind === "item") {
      onSelect(row.item.id);
      setQuery(row.item.name);
    } else {
      onCreateNew?.(query.trim());
    }
    setOpen(false);
  }

  const { activeIndex, setActiveIndex, onKeyDown, reset } = useDropdownNav(rows, select, () => setOpen(false));

  return (
    <div className="relative" ref={wrapRef}>
      <input
        className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
        placeholder={placeholder}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          reset();
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={open}>
        <div className="bg-white border border-slate-200 rounded-md shadow-lg max-h-56 overflow-y-auto overflow-x-hidden">
          {rows.map((row, i) => (
            <div
              key={row.kind === "item" ? row.item.id : "__create__"}
              className={`px-3 py-2 text-sm cursor-pointer border-b border-slate-100 last:border-b-0 ${
                i === activeIndex ? "bg-slate-50" : "hover:bg-slate-50"
              } ${row.kind === "create" ? "text-emerald-700 font-medium" : ""}`}
              onMouseDown={() => select(row)}
              onMouseEnter={() => setActiveIndex(i)}
            >
              {row.kind === "item" ? (
                <>
                  {row.item.name}
                  {row.item.sub ? <span className="text-slate-400"> — {row.item.sub}</span> : null}
                </>
              ) : (
                <>+ New {createLabel}{query.trim() ? ` "${query.trim()}"` : ""}</>
              )}
            </div>
          ))}
        </div>
      </DropdownPortal>
    </div>
  );
}
