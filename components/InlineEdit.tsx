"use client";

import { useState, useRef, useEffect } from "react";
import { useDropdownNav } from "@/lib/useDropdownNav";
import DropdownPortal from "./DropdownPortal";
import Modal from "./Modal";

// Reusable inline, click-to-edit cell components (BUILD_SPEC §0 rule 1).
// Text/number commit on blur (and Enter). Date commits on change.
// Select commits on pick or on blur-with-freehand-create. Multiselect
// commits per-toggle immediately. Every dropdown variant supports
// Up/Down/Enter/Escape.

// Click-to-edit: at rest this renders as plain wrapping text (so long
// values wrap onto multiple lines and fit their column instead of being
// clipped by an <input>, which never wraps regardless of CSS). Clicking
// swaps in an actual <input> for editing, same as the source prototype's
// startTextInlineEdit — commits on blur/Enter, same as before.
export function InlineText({
  value,
  onCommit,
  placeholder,
  className,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  function commit() {
    setEditing(false);
    if (draft !== value) onCommit(draft);
  }

  if (!editing) {
    return (
      <div
        className={`inline-cell ${!value ? "inline-cell-empty" : ""} ${className ?? ""}`}
        tabIndex={0}
        onClick={() => setEditing(true)}
        onFocus={() => setEditing(true)}
      >
        {value || placeholder || "—"}
      </div>
    );
  }

  return (
    <input
      autoFocus
      className={`inline-cell ${className ?? ""}`}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") { setDraft(value); setEditing(false); }
      }}
    />
  );
}

function toHref(value: string): string {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

// Same click-to-edit storage as InlineText, but for URL fields (Website,
// LinkedIn) where the at-rest value doubles as a link: a single click
// opens it in a new tab, a double click edits it instead. A real <a> can't
// do this — the browser navigates on the first click of a double click,
// before a dblclick event ever fires — so a single click is held for a
// beat to see whether a second one arrives and turns it into an edit.
export function InlineLink({
  value,
  onCommit,
  placeholder,
  className,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);
  useEffect(() => () => { if (clickTimer.current) clearTimeout(clickTimer.current); }, []);

  function commit() {
    setEditing(false);
    if (draft !== value) onCommit(draft);
  }

  function handleClick() {
    // The browser fires `click` once per press, so a double click runs
    // this twice before `dblclick` fires — clear the first click's pending
    // timer here, or it survives (orphaned) past the ref being overwritten
    // and still opens the link.
    if (clickTimer.current) clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null;
      window.open(toHref(value), "_blank", "noopener,noreferrer");
    }, 220);
  }

  function handleDoubleClick() {
    if (clickTimer.current) { clearTimeout(clickTimer.current); clickTimer.current = null; }
    setEditing(true);
  }

  if (!editing) {
    if (!value) {
      return (
        <div
          className={`inline-cell inline-cell-empty ${className ?? ""}`}
          tabIndex={0}
          onClick={() => setEditing(true)}
          onFocus={() => setEditing(true)}
        >
          {placeholder || "—"}
        </div>
      );
    }
    return (
      <div
        className={`inline-cell inline-link ${className ?? ""}`}
        tabIndex={0}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        title="Click to open the link, double-click to edit"
      >
        {value}
      </div>
    );
  }

  return (
    <input
      autoFocus
      className={`inline-cell ${className ?? ""}`}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") { setDraft(value); setEditing(false); }
      }}
    />
  );
}

// Long free-text in a narrow column (e.g. Contact Summary). InlineText's
// single-line <input> would show only a sliver of a paragraph-length value
// while editing; this opens a roomy anchored panel instead, so the whole
// thing is readable — and editable — in one view. Commits on click-away.
export function InlineTextarea({
  value,
  onCommit,
  placeholder,
}: {
  value: string;
  onCommit: (v: string) => void;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  // Grow to fit the content so there's no inner scrollbar to hunt through.
  // Measured on the next frame: on the open render the portal hasn't been
  // positioned yet, so the textarea's width — and therefore how many lines
  // the text wraps to — isn't final and scrollHeight reads far too small.
  useEffect(() => {
    if (!editing) return;
    let raf = 0;
    function fit() {
      const el = areaRef.current;
      if (!el) {
        raf = requestAnimationFrame(fit);
        return;
      }
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
    }
    raf = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(raf);
  }, [editing, draft]);

  useEffect(() => {
    if (!editing) return;
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setEditing(false);
      if (draft !== value) onCommit(draft);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, draft, value]);

  return (
    <div className="relative" ref={wrapRef}>
      <div
        className={`inline-cell ${!value ? "inline-cell-empty" : ""}`}
        tabIndex={0}
        onClick={() => setEditing(true)}
        onFocus={() => setEditing(true)}
      >
        {value || placeholder || "—"}
      </div>
      <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={editing} minWidth={380}>
        <div className="dropdown-panel" style={{ width: "100%", position: "static", margin: 0, maxHeight: "none", padding: 8 }}>
          <textarea
            ref={areaRef}
            autoFocus
            className="input"
            style={{ resize: "none", overflowY: "auto" }}
            value={draft}
            placeholder={placeholder}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") { setDraft(value); setEditing(false); }
              // Enter adds a line; Cmd/Ctrl+Enter saves and closes.
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                setEditing(false);
                if (draft !== value) onCommit(draft);
              }
            }}
          />
        </div>
      </DropdownPortal>
    </div>
  );
}

export function InlineNumber({
  value,
  onCommit,
  placeholder,
}: {
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  useEffect(() => setDraft(value === undefined ? "" : String(value)), [value]);

  function commit() {
    const parsed = draft.trim() === "" ? undefined : Number(draft);
    if (parsed !== value) onCommit(Number.isNaN(parsed) ? undefined : parsed);
  }

  return (
    <input
      type="number"
      className={`inline-cell ${!draft ? "inline-cell-empty" : ""}`}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

// Dollar-formatted number field — shows "$2,000,000" at rest, drops to a
// plain editable number on focus, reformats on blur. Used for Purchase
// Price / NOI so large figures are actually readable at a glance.
export function InlineCurrency({
  value,
  onCommit,
  placeholder,
}: {
  value: number | undefined;
  onCommit: (v: number | undefined) => void;
  placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  useEffect(() => {
    if (!editing) setDraft(value === undefined ? "" : String(value));
  }, [value, editing]);

  function commit() {
    setEditing(false);
    const cleaned = draft.replace(/[^0-9.-]/g, "");
    const parsed = cleaned.trim() === "" ? undefined : Number(cleaned);
    if (parsed !== value) onCommit(parsed === undefined || Number.isNaN(parsed) ? undefined : parsed);
  }

  const display = editing ? draft : value !== undefined ? `$${value.toLocaleString("en-US")}` : "";

  return (
    <input
      type="text"
      inputMode="decimal"
      className={`inline-cell ${!display ? "inline-cell-empty" : ""}`}
      value={display}
      placeholder={placeholder}
      onFocus={() => { setEditing(true); setDraft(value === undefined ? "" : String(value)); }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") { setDraft(value === undefined ? "" : String(value)); setEditing(false); }
      }}
    />
  );
}

export function InlineDate({
  value,
  onCommit,
}: {
  value: string | undefined;
  onCommit: (v: string | undefined) => void;
}) {
  return (
    <input
      type="date"
      className="inline-cell"
      value={value ?? ""}
      onChange={(e) => onCommit(e.target.value || undefined)}
    />
  );
}

// Click-to-edit, same pattern as InlineText: a wrapping display div at
// rest, swapping to the real input+dropdown only while active, so long
// option labels wrap in their column instead of clipping inside an input.
export function InlineSelect({
  value,
  options,
  onCommit,
  placeholder,
  allowCreate = true,
  createLabel = "value",
}: {
  value: string;
  options: string[];
  onCommit: (v: string) => void;
  placeholder?: string;
  allowCreate?: boolean;
  createLabel?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
      setEditing(false);
      if (draft !== value) onCommit(draft);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, value]);

  const q = draft.trim().toLowerCase();
  const matches = q ? options.filter((o) => o.toLowerCase().includes(q)) : options;
  const exact = options.some((o) => o.toLowerCase() === q);
  const items: Array<{ kind: "option" | "create"; label: string }> = [
    ...matches.map((m) => ({ kind: "option" as const, label: m })),
    ...(allowCreate && q && !exact ? [{ kind: "create" as const, label: draft.trim() }] : []),
  ];

  function select(v: string) {
    setDraft(v);
    setOpen(false);
    setEditing(false);
    if (v !== value) onCommit(v);
  }

  const { activeIndex, setActiveIndex, onKeyDown, reset } = useDropdownNav(
    items,
    (item) => select(item.label),
    () => setOpen(false)
  );

  if (!editing) {
    return (
      <div
        className={`inline-cell ${!value ? "inline-cell-empty" : ""}`}
        tabIndex={0}
        onClick={() => { setEditing(true); setOpen(true); }}
        onFocus={() => { setEditing(true); setOpen(true); }}
      >
        {value || placeholder || "—"}
      </div>
    );
  }

  return (
    <div className="relative" ref={wrapRef}>
      <input
        autoFocus
        className={`inline-cell ${!draft ? "inline-cell-empty" : ""}`}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => {
          setDraft(e.target.value);
          setOpen(true);
          reset();
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={open && items.length > 0} minWidth={220}>
        <div className="dropdown-panel" style={{ width: "100%", position: "static", margin: 0 }}>
          {items.map((item, i) => (
            <div
              key={item.kind + item.label}
              className={`dropdown-option ${item.kind === "create" ? "dropdown-option-create" : ""} ${i === activeIndex ? "dropdown-option-active" : ""}`}
              onMouseDown={() => select(item.label)}
              onMouseEnter={() => setActiveIndex(i)}
            >
              {item.kind === "create" ? `+ New ${createLabel} "${item.label}"` : item.label}
            </div>
          ))}
        </div>
      </DropdownPortal>
    </div>
  );
}

// A simpler sibling of InlineSelect for small fixed-ish enums (e.g. Type):
// no search-to-filter — the full option list is always shown — plus a
// "+ Add" row pinned at the bottom of the dropdown (not scrolled away with
// the options) that opens a small popup for adding a genuinely new value
// to the shared master list, rather than typing inline in the dropdown.
export function InlineSelectList({
  value,
  options,
  onCommit,
  onAddOption,
  placeholder,
  addLabel = "type",
}: {
  value: string;
  options: string[];
  onCommit: (v: string) => void;
  onAddOption: (v: string) => void;
  placeholder?: string;
  addLabel?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newValue, setNewValue] = useState("");
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
      setEditing(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function select(v: string) {
    setOpen(false);
    setEditing(false);
    if (v !== value) onCommit(v);
  }

  function openAdd() {
    setOpen(false);
    setNewValue("");
    setAddOpen(true);
  }

  function saveNew() {
    const v = newValue.trim();
    if (!v) return;
    onAddOption(v);
    setAddOpen(false);
    setEditing(false);
    if (v !== value) onCommit(v);
  }

  const addPopup = (
    <Modal open={addOpen} onClose={() => { setAddOpen(false); setEditing(false); }} title={`Add ${addLabel}`}>
      <div className="space-y-3">
        <input
          autoFocus
          className="input"
          placeholder={`New ${addLabel} name...`}
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveNew(); } }}
        />
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={() => { setAddOpen(false); setEditing(false); }}>Back</button>
          <button className="btn-primary" onClick={saveNew}>Add</button>
        </div>
      </div>
    </Modal>
  );

  if (!editing) {
    return (
      <>
        <div
          className={`inline-cell ${!value ? "inline-cell-empty" : ""}`}
          tabIndex={0}
          onClick={(e) => { e.stopPropagation(); setEditing(true); setOpen(true); }}
          onFocus={() => { setEditing(true); setOpen(true); }}
        >
          {value || placeholder || "—"}
        </div>
        {addPopup}
      </>
    );
  }

  return (
    <div className="relative" ref={wrapRef} onClick={(e) => e.stopPropagation()}>
      <div
        className="inline-cell"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
      >
        {value || placeholder || "—"}
      </div>
      <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={open} minWidth={220}>
        <div
          className="dropdown-panel"
          style={{ width: "100%", position: "static", margin: 0, maxHeight: 280, overflow: "hidden", display: "flex", flexDirection: "column" }}
        >
          <div style={{ overflowY: "auto", flex: "1 1 auto" }}>
            {options.map((opt) => (
              <div
                key={opt}
                className={`dropdown-option ${opt === value ? "dropdown-option-active" : ""}`}
                onMouseDown={() => select(opt)}
              >
                {opt}
              </div>
            ))}
          </div>
          <div style={{ flex: "0 0 auto", borderTop: "1px solid var(--border-soft)" }}>
            <div
              className="dropdown-option dropdown-option-create"
              onMouseDown={(e) => { e.preventDefault(); openAdd(); }}
            >
              + Add {addLabel}
            </div>
          </div>
        </div>
      </DropdownPortal>
      {addPopup}
    </div>
  );
}

export function InlineMultiSelect({
  values,
  options,
  onCommit,
  renderLabel,
}: {
  values: string[];
  options: string[];
  onCommit: (v: string[]) => void;
  renderLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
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

  function toggle(opt: string) {
    if (values.includes(opt)) onCommit(values.filter((v) => v !== opt));
    else onCommit([...values, opt]);
  }

  const q = search.trim().toLowerCase();
  const filtered = q ? options.filter((o) => o.toLowerCase().includes(q)) : options;

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        className="inline-cell text-left flex flex-wrap gap-1"
        onClick={() => setOpen((o) => !o)}
      >
        {values.length === 0 ? (
          <span className="inline-cell-empty">{renderLabel ?? "None"}</span>
        ) : (
          values.map((v) => (
            <span key={v} className="tag-pill">
              {v}
            </span>
          ))
        )}
      </button>
      <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={open} minWidth={256}>
        <div className="dropdown-panel" style={{ width: "100%", position: "static", margin: 0 }}>
          <div className="p-1.5 border-b" style={{ borderColor: "var(--border-soft)" }}>
            <input
              autoFocus
              className="input"
              style={{ padding: "6px 8px", fontSize: "12.5px" }}
              placeholder="Search..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false);
              }}
            />
          </div>
          {filtered.map((opt) => (
            <label key={opt} className="dropdown-option flex items-center gap-2">
              <input
                type="checkbox"
                checked={values.includes(opt)}
                onChange={() => toggle(opt)}
              />
              {opt}
            </label>
          ))}
        </div>
      </DropdownPortal>
    </div>
  );
}
