"use client";

import { useMemo, useState } from "react";
import { ComposableMap, Geographies, Geography, Marker } from "react-simple-maps";
import { STATE_NAME_TO_ABBR, STATE_LABEL_POSITIONS, expandGeographyEntry } from "@/lib/usStateGeo";

const GEO_URL = "/us-states-10m.json";

// Free, self-hosted — no Google Maps, no API key, no per-load cost. Shades
// each state by how many of the currently-filtered buyer needs touch it
// (directly, or via a region/"National" geography tag), so it reflects
// search + the Type/Subtype/Developer-only filters live. Clicking a state
// toggles it into selectedStates (multi-select, OR logic) so the parent
// can narrow the table to buyer needs touching any selected state — a
// "National" buyer need expands to every state, so it always matches
// whatever is selected without any special-casing here.
export default function BuyerNeedsMap({
  items, label, selectedStates, onToggleState, noMargin = false,
}: {
  items: { geography?: string[] }[];
  label: string;
  selectedStates: string[];
  onToggleState: (abbr: string) => void;
  // Set when a parent already provides its own bottom margin (e.g.
  // wrapping this in a flex row alongside the tenant logo wall) so the
  // two don't stack an extra gap on top of each other.
  noMargin?: boolean;
}) {
  const [hover, setHover] = useState<string | null>(null);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const item of items) {
      const states = new Set<string>();
      for (const entry of item.geography ?? []) {
        for (const abbr of expandGeographyEntry(entry)) states.add(abbr);
      }
      for (const abbr of states) m.set(abbr, (m.get(abbr) ?? 0) + 1);
    }
    return m;
  }, [items]);

  const max = Math.max(1, ...counts.values());

  function fillFor(abbr: string) {
    const n = counts.get(abbr) ?? 0;
    if (n === 0) return "var(--surface-2, #e8e5df)";
    const intensity = 0.15 + 0.85 * (n / max);
    return `rgba(31, 94, 66, ${intensity.toFixed(3)})`;
  }

  return (
    <div className={`card${noMargin ? "" : " mb-6"}`} style={{ padding: "0.75rem 1rem", height: "100%" }}>
      <div className="flex items-start justify-between mb-2 gap-4">
        <p className="text-sm font-medium" style={{ color: "var(--text-dim)" }}>
          {label}
          <span className="text-xs font-normal" style={{ color: "var(--text-dimmer)" }}> — click a state to filter, click again to remove</span>
        </p>
        {(selectedStates.length > 0 || hover) && (
          <div
            className="rounded-lg flex-shrink-0"
            style={{ background: "var(--panel-2)", border: "1px solid var(--border-soft)", padding: "0.75rem 1rem", minWidth: "15rem" }}
          >
            {selectedStates.length > 0 && (
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-semibold">
                  {selectedStates.length} state{selectedStates.length === 1 ? "" : "s"} selected
                </span>
                <button type="button" className="btn-text text-xs" onClick={() => selectedStates.forEach(onToggleState)}>
                  Clear
                </button>
              </div>
            )}
            <div className="space-y-0.5">
              {selectedStates.map((s) => (
                <div key={s} className="flex items-center justify-between text-sm">
                  <span className="font-semibold">{s}</span>
                  <span style={{ color: "var(--text-dim)" }}>
                    {counts.get(s) ?? 0} buyer need{(counts.get(s) ?? 0) === 1 ? "" : "s"}
                  </span>
                </div>
              ))}
              {hover && !selectedStates.includes(hover) && (
                <div className="flex items-center justify-between text-sm" style={{ color: "var(--text-dimmer)" }}>
                  <span className="font-semibold">{hover}</span>
                  <span>{counts.get(hover) ?? 0} buyer need{(counts.get(hover) ?? 0) === 1 ? "" : "s"}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <ComposableMap projection="geoAlbersUsa" style={{ width: "100%", height: "520px" }}>
        <Geographies geography={GEO_URL}>
          {({ geographies }) =>
            geographies.map((geo) => {
              const abbr = STATE_NAME_TO_ABBR[(geo.properties?.name as string) ?? ""];
              const isHover = !!abbr && hover === abbr;
              const isSelected = !!abbr && selectedStates.includes(abbr);
              return (
                <Geography
                  key={geo.rsmKey}
                  geography={geo}
                  tabIndex={-1}
                  onMouseEnter={() => setHover(abbr ?? null)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => { if (abbr) onToggleState(abbr); }}
                  style={{
                    fill: fillFor(abbr),
                    stroke: isSelected ? "var(--accent-mint)" : isHover ? "var(--text)" : "var(--surface-0, #fff)",
                    strokeWidth: isSelected ? 7 : isHover ? 2 : 1.25,
                    outline: "none",
                    cursor: "pointer",
                  }}
                />
              );
            })
          }
        </Geographies>
        {Object.entries(STATE_LABEL_POSITIONS).map(([abbr, coordinates]) => (
          <Marker key={abbr} coordinates={coordinates} style={{ pointerEvents: "none" }}>
            <text
              textAnchor="middle"
              dominantBaseline="middle"
              style={{
                fontSize: 7,
                fontWeight: 600,
                fill: "var(--text)",
                paintOrder: "stroke",
                stroke: "var(--bg)",
                strokeWidth: 2.5,
                strokeLinejoin: "round",
              }}
            >
              {abbr}
            </text>
          </Marker>
        ))}
      </ComposableMap>
    </div>
  );
}
