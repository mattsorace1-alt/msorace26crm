"use client";

import { useState, useRef, useEffect } from "react";
import { useDropdownNav } from "@/lib/useDropdownNav";
import DropdownPortal from "./DropdownPortal";
import { nominatimSearch } from "@/lib/nominatim";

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
// with no house number (rule 13). Only real city-like places fill the city
// field — county is never used as a city stand-in (it's the one thing this
// is explicitly not supposed to show).
function parseResult(r: AddressResult, typedValue: string) {
  const a = r.address || {};
  const typedNumber = typedValue.trim().match(/^(\d+[A-Za-z]?)\b/)?.[1];
  const houseNumber = a.house_number || typedNumber;
  // Nominatim occasionally returns a result with no road at all (a bare
  // county/region match) — r.display_name in that case is the entire
  // comma-separated address ("..., County, State, ZIP, United States"),
  // which is exactly the noise this field should never show. Fall back to
  // whatever the user actually typed instead of showing that raw string.
  const street = [houseNumber, a.road].filter(Boolean).join(" ") || typedValue.trim();
  const city = a.city || a.town || a.village || a.hamlet || a.suburb || "";
  const stateAbbr = STATE_ABBR[(a.state || "").toLowerCase()] || "";
  return { street, city, stateAbbr, zip: a.postcode || "" };
}

// Same street/city/state/zip, different source address — a POI search
// ("Dollar General", "Aspen Dental") routinely returns the same building
// from several data layers, which reads as the dropdown being broken
// ("the right one isn't there... wait, it's one of these five identical
// rows").
function dedupeResults(results: AddressResult[], typedValue: string): AddressResult[] {
  const seen = new Set<string>();
  const out: AddressResult[] = [];
  for (const r of results) {
    const { street, city, stateAbbr, zip } = parseResult(r, typedValue);
    const key = `${street.toLowerCase()}|${city.toLowerCase()}|${stateAbbr}|${zip}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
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
  const [lookupFailed, setLookupFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestQueryRef = useRef(0);
  const justSelectedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  // Don't leave a request (or its retries) running after this field is gone.
  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function runSearch(v: string) {
    const queryId = ++latestQueryRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setLookupFailed(false);
    setOpen(true);

    (async () => {
      const outcome = await nominatimSearch<AddressResult>(
        { addressdetails: "1", limit: "8", countrycodes: "us", q: v },
        { signal: controller.signal }
      );
      // Ignore stale responses from an earlier keystroke that resolved late.
      if (queryId !== latestQueryRef.current) return;
      if (outcome.ok) {
        setResults(dedupeResults(outcome.results, v));
        setLookupFailed(false);
      } else {
        // A timeout or rate-limit is not the same as "no such address" —
        // say so, so a lookup that never ran doesn't read as "not found".
        setResults([]);
        setLookupFailed(true);
      }
      setLoading(false);
    })();
  }

  function handleInput(v: string) {
    onChange(v);
    reset();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (v.trim().length < 3) {
      abortRef.current?.abort();
      latestQueryRef.current++;
      setResults([]);
      setOpen(false);
      setLoading(false);
      setLookupFailed(false);
      return;
    }
    setLoading(true);
    setLookupFailed(false);
    setOpen(true);
    debounceRef.current = setTimeout(() => runSearch(v), 350);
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
          {!loading && lookupFailed && (
            <div className="dropdown-option" style={{ color: "var(--text-dim)" }}>
              <div>Address lookup is unavailable right now — it didn&apos;t load, so this doesn&apos;t mean the address is wrong.</div>
              <button
                type="button"
                className="btn-text mt-1"
                onMouseDown={(e) => { e.preventDefault(); runSearch(value); }}
              >
                Try again
              </button>
              <div className="mt-1 text-xs">Or just type the address and fill city/state/zip yourself.</div>
            </div>
          )}
          {!loading && !lookupFailed && results.length === 0 && (
            <div className="dropdown-option text-slate-400">No matches — you can still type the address and fill city/state/zip yourself</div>
          )}
          {!loading && !lookupFailed && results.map((r, i) => {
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
