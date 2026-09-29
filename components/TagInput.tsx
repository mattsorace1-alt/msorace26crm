"use client";

import { useState, useRef, useEffect } from "react";
import DropdownPortal from "./DropdownPortal";

export default function TagInput({
  tags,
  onChange,
  suggestions,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
}) {
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function addTag(raw: string) {
    const t = raw.trim();
    if (!t) return;
    if (!tags.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...tags, t]);
    setInput("");
    setOpen(false);
  }

  function removeTag(t: string) {
    onChange(tags.filter((x) => x !== t));
  }

  const q = input.trim().toLowerCase();
  const available = suggestions.filter((s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase()));
  const matches = (q ? available.filter((s) => s.toLowerCase().includes(q)) : available).slice(0, 7);
  const exactExists = available.some((s) => s.toLowerCase() === q) || tags.some((t) => t.toLowerCase() === q);

  return (
    <div className="relative" ref={wrapRef}>
      <div className="input flex flex-wrap gap-1.5 items-center" style={{ minHeight: "40px", height: "auto", paddingTop: "6px", paddingBottom: "6px" }}>
        {tags.map((t) => (
          <span key={t} className="pill pill-emerald flex items-center gap-1">
            {t}
            <button type="button" onClick={() => removeTag(t)} className="font-bold leading-none">
              ×
            </button>
          </span>
        ))}
        <input
          className="flex-1 min-w-[120px] outline-none text-sm"
          style={{ background: "transparent" }}
          value={input}
          placeholder={tags.length ? "" : "e.g. Developer, Short-Term Lease Buyer..."}
          onChange={(e) => { setInput(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); addTag(input); }
          }}
        />
      </div>
      <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={open && (matches.length > 0 || (!exactExists && !!input.trim()))}>
        <div className="bg-white border border-slate-200 rounded-md shadow-lg max-h-56 overflow-y-auto overflow-x-hidden">
          {matches.map((s) => (
            <div
              key={s}
              className="px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0"
              onMouseDown={() => addTag(s)}
            >
              {s}
            </div>
          ))}
          {!exactExists && input.trim() && (
            <div
              className="px-3 py-2 text-sm text-emerald-700 font-medium cursor-pointer border-t border-slate-100"
              onMouseDown={() => addTag(input)}
            >
              + Create &quot;{input.trim()}&quot;
            </div>
          )}
        </div>
      </DropdownPortal>
    </div>
  );
}
