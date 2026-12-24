"use client";

import { useState } from "react";
import { tenantLogoUrl } from "@/lib/tenantLogos";

function initials(name: string): string {
  const words = name.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

// Sits next to the Developer Buyer Needs map — `tenants` tracks
// search/Type/Subtype/clicked states (like the table) but NOT the Tenant
// filter itself, so every logo stays visible and clickable even once some
// are selected — the same "click to toggle, others stay put" pattern the
// map uses for states. Clicking a tile toggles it into/out of the Tenant
// filter (multi-select, OR logic), which is what actually narrows the
// table/map. A tenant with no known domain, or whose logo 404s, falls
// back to an initials badge rather than a broken image or being silently
// dropped.
export default function TenantLogos({
  tenants, selected, onToggle,
}: {
  tenants: string[];
  selected: string[];
  onToggle: (tenant: string) => void;
}) {
  const [failed, setFailed] = useState<Set<string>>(new Set());

  return (
    <div
      className="card flex-shrink-0 flex flex-col"
      style={{ width: "220px", padding: "0.75rem 1rem" }}
    >
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-medium" style={{ color: "var(--text-dim)" }}>
          Tenants{tenants.length > 0 && (
            <span className="text-xs font-normal" style={{ color: "var(--text-dimmer)" }}> ({tenants.length})</span>
          )}
        </p>
        {selected.length > 0 && (
          <button type="button" className="btn-text text-xs" onClick={() => selected.forEach(onToggle)}>
            Clear
          </button>
        )}
      </div>
      {tenants.length === 0 ? (
        <p className="text-xs" style={{ color: "var(--text-dimmer)" }}>No tenants to show yet.</p>
      ) : (
        <div
          className="flex-1 overflow-y-auto min-h-0"
          style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "0.5rem", alignContent: "start" }}
        >
          {tenants.map((t) => {
            const url = failed.has(t) ? null : tenantLogoUrl(t);
            const isSelected = selected.includes(t);
            return (
              <button
                key={t}
                type="button"
                title={t}
                onClick={() => onToggle(t)}
                className="rounded-lg flex flex-col items-center justify-center text-center"
                style={{
                  background: isSelected ? "var(--panel)" : "var(--panel-2)",
                  border: `1.5px solid ${isSelected ? "var(--accent)" : "var(--border-soft)"}`,
                  boxShadow: isSelected ? "0 0 0 2px var(--accent-ring, var(--accent)) inset" : "none",
                  padding: "0.5rem 0.25rem",
                  minHeight: "70px",
                  cursor: "pointer",
                }}
              >
                {url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={url}
                    alt={t}
                    width={32}
                    height={32}
                    style={{ objectFit: "contain", marginBottom: "0.25rem" }}
                    onError={() => setFailed((prev) => new Set(prev).add(t))}
                  />
                ) : (
                  <div
                    className="flex items-center justify-center rounded-full flex-shrink-0"
                    style={{ width: 32, height: 32, background: "var(--accent)", color: "#fff", fontSize: 12, fontWeight: 700, marginBottom: "0.25rem" }}
                  >
                    {initials(t)}
                  </div>
                )}
                <span className="text-xs leading-tight" style={{ color: "var(--text-dim)", wordBreak: "break-word" }}>{t}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
