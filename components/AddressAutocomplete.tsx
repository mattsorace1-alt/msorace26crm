"use client";

import { useState, useRef, useEffect } from "react";
import { useDropdownNav } from "@/lib/useDropdownNav";
import DropdownPortal from "./DropdownPortal";

type AddressResult = {
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    house_number?: string;
    road?: string;
    city?: string;
    town?: string;
    village?: string;
    hamlet?: string;
    suburb?: string;
    county?: string;
    state?: string;
    postcode?: string;
  };
};

const STATE_ABBR: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO",
  connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID",
  illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA",
  maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS",
  missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK",
  oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD",
  tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA",
  "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "district of columbia": "DC",
};

export type AddressFill = { address: string; city: string; state: string; zip: string; lat: number; lng: number };

// Derive { street, city, stateAbbr } from a Nominatim result, falling back
// to a leading number the user actually typed when the match is road-level
// with no house number (rule 13).
function parseResult(r: AddressResult, typedValue: string) {
  const a = r.address || {};
  const typedNumber = typedValue.trim().match(/^(\d+[A-Za-z]?)\b/)?.[1];
  const houseNumber = a.house_number || typedNumber;
  const street = [houseNumber, a.road].filter(Boolean).join(" ") || r.display_name;
  const city = a.city || a.town || a.village || a.hamlet || a.suburb || a.county || "";
  const stateAbbr = STATE_ABBR[(a.state || "").toLowerCase()] || "";
  return { street, city, stateAbbr, zip: a.postcode || "" };
}

export default function AddressAutocomplete({
  value,
  onChange,
  onFill,
  onBlurCommit,
  inputClassName = "input",
  placeholder = "Start typing an address...",
}: {
  value: string;
  onChange: (v: string) => void;
  onFill: (fill: AddressFill) => void;
  // Inline-edit contexts (vs. the one-shot Add Property form) auto-save —
  // fires on blur only when the user typed/edited without picking a
  // suggestion from the dropdown (picking one already commits via onFill).
  onBlurCommit?: (raw: string) => void;
  inputClassName?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<AddressResult[]>([]);
  const [loading, setLoading] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestQueryRef = useRef(0);
  const justSelectedRef = useRef(false);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function handleInput(v: string) {
    onChange(v);
    reset();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (v.trim().length < 3) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }
    const queryId = ++latestQueryRef.current;
    setLoading(true);
    setOpen(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=8&countrycodes=us&q=${encodeURIComponent(v)}`;
        const res = await fetch(url, { headers: { "Accept-Language": "en" } });
        const json: AddressResult[] = res.ok ? await res.json() : [];
        // Ignore stale responses from an earlier keystroke that resolved late.
        if (queryId !== latestQueryRef.current) return;
        setResults(json);
      } catch {
        if (queryId === latestQueryRef.current) setResults([]);
      } finally {
        if (queryId === latestQueryRef.current) setLoading(false);
      }
    }, 350);
  }

  function selectResult(r: AddressResult) {
    const { street, city, stateAbbr, zip } = parseResult(r, value);
    justSelectedRef.current = true;
    onChange(street);
    onFill({ address: street, city, state: stateAbbr, zip, lat: parseFloat(r.lat), lng: parseFloat(r.lon) });
    setOpen(false);
  }

  function handleBlur() {
    if (justSelectedRef.current) {
      justSelectedRef.current = false;
      return;
    }
    onBlurCommit?.(value);
  }

  const { activeIndex, setActiveIndex, onKeyDown, reset } = useDropdownNav(results, selectResult, () => setOpen(false));

  return (
    <div className="relative" ref={wrapRef}>
      <input
        className={`${inputClassName} ${inputClassName === "inline-cell" && !value ? "inline-cell-empty" : ""}`}
        placeholder={placeholder}
        value={value}
        onChange={(e) => handleInput(e.target.value)}
        onFocus={() => { if (results.length) setOpen(true); }}
        onKeyDown={onKeyDown}
        onBlur={handleBlur}
      />
      <DropdownPortal anchorRef={wrapRef} panelRef={panelRef} open={open}>
        <div className="dropdown-panel" style={{ width: "100%", position: "static", margin: 0 }}>
          {loading && <div className="dropdown-option text-slate-400">Searching...</div>}
          {!loading && results.length === 0 && (
            <div className="dropdown-option text-slate-400">No matches — you can still type the address and fill city/state/zip yourself</div>
          )}
          {!loading && results.map((r, i) => {
            const { street, city, stateAbbr } = parseResult(r, value);
            return (
              <div
                key={i}
                className={`dropdown-option ${i === activeIndex ? "dropdown-option-active" : ""}`}
                onMouseDown={() => selectResult(r)}
                onMouseEnter={() => setActiveIndex(i)}
              >
                {street}
                {(city || stateAbbr) && <span className="text-slate-400"> — {[city, stateAbbr].filter(Boolean).join(", ")}</span>}
              </div>
            );
          })}
        </div>
      </DropdownPortal>
    </div>
  );
}
