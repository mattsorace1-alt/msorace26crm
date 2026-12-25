"use client";

import { useState } from "react";
import { tenantLogoUrl } from "@/lib/tenantLogos";

function initials(name: string): string {
  const words = name.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

// A full-width wrapping strip above the map, not a narrow sidebar column —
// at up to 100+ tenants, a narrow fixed-width column with its own internal
// scroll either broke (its content forced the whole flex row, and the page
// under it, to balloon in height) or still took many tall rows to get
// through. Small icon-only tiles that wrap across the page fit far more
// per row, so the whole wall — and the table below it — stays reachable
// with ordinary page scrolling instead of a tall column or a nested
// scroll area. `tenants` tracks search/Type/Subtype/clicked states (like
// the table) but NOT the Tenant filter itself, so every tile stays
// visible and clickable even once some are selected — the same "click to
// toggle, others stay put" pattern the map uses for states. Clicking a
// tile toggles it into/out of the Tenant filter (multi-select, OR logic).
// A tenant with no known domain, or whose logo 404s, falls back to an
// initials badge; the tenant name is always available as a tooltip.
export default function TenantLogos({
  tenants, selected, onToggle,
}: {
  tenants: string[];
  selected: string[];
  onToggle: (tenant: string) => void;
}) {
  const [failed, setFailed] = useState<Set<string>>(new Set());

  if (tenants.length === 0) return null;

  return (
    <div className="card mb-6" style={{ padding: "0.75rem 1rem" }}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-medium" style={{ color: "var(--text-dim)" }}>
          Tenants <span className="text-xs font-normal" style={{ color: "var(--text-dimmer)" }}>({tenants.length}) — click to filter</span>
        </p>
        {selected.length > 0 && (
          <button type="button" className="btn-text text-xs" onClick={() => selected.forEach(onToggle)}>
            Clear
          </button>
        )}
      </div>
      <div className="flex flex-wrap" style={{ gap: "0.375rem" }}>
        {tenants.map((t) => {
          const url = failed.has(t) ? null : tenantLogoUrl(t);
          const isSelected = selected.includes(t);
          return (
            <button
              key={t}
              type="button"
              title={t}
              onClick={() => onToggle(t)}
              className="rounded-md flex items-center justify-center flex-shrink-0"
              style={{
                width: 36,
                height: 36,
                background: isSelected ? "var(--panel)" : "var(--panel-2)",
                border: `1.5px solid ${isSelected ? "var(--accent)" : "var(--border-soft)"}`,
                boxShadow: isSelected ? "0 0 0 2px var(--accent-ring, var(--accent)) inset" : "none",
                cursor: "pointer",
              }}
            >
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={url}
                  alt={t}
                  width={22}
                  height={22}
                  style={{ objectFit: "contain" }}
                  onError={() => setFailed((prev) => new Set(prev).add(t))}
                />
              ) : (
                <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text-dim)" }}>{initials(t)}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
