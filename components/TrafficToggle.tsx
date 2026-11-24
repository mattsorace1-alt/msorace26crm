// Shared "Traffic" toggle button + color-key legend, overlaid on both map
// implementations (PropertyMap and GoogleDealsMap) — kept as one component
// so the look/behavior never drifts between the two.
const BUCKETS: Array<{ color: string; label: string }> = [
  { color: "#C62828", label: "40k+" },
  { color: "#EF6C00", label: "25k–40k" },
  { color: "#F9A825", label: "15k–25k" },
  { color: "#9E9D24", label: "7k–15k" },
  { color: "#2E7D32", label: "<7k vehicles/day" },
];

export default function TrafficToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    // Bottom-left, with the legend stacked upward from the button (via
    // column-reverse) rather than downward — placed here so it never
    // overlaps the zoom/map-type controls the maps already put top-right,
    // or the "flag this spot" hint text some maps show just below them.
    <div style={{ position: "absolute", bottom: 10, left: 10, zIndex: 5, display: "flex", flexDirection: "column-reverse", gap: 6 }}>
      <button
        type="button"
        onClick={onToggle}
        style={{
          fontSize: 12,
          fontWeight: 600,
          padding: "6px 10px",
          borderRadius: 6,
          border: "1px solid #D9B87A",
          cursor: "pointer",
          background: on ? "#C62828" : "#FFFFFF",
          color: on ? "#FFFFFF" : "#333333",
          boxShadow: "0 1px 3px rgba(0,0,0,.3)",
          alignSelf: "flex-start",
        }}
      >
        {on ? "✓ " : ""}Traffic
      </button>
      {on && (
        <div
          style={{
            background: "#FFFFFF",
            borderRadius: 6,
            padding: "6px 8px",
            fontSize: 10,
            lineHeight: 1.5,
            boxShadow: "0 1px 3px rgba(0,0,0,.3)",
            color: "#333333",
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 3 }}>Daily traffic (FHWA)</div>
          {BUCKETS.map((b) => (
            <div key={b.label} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ display: "inline-block", width: 10, height: 10, background: b.color, borderRadius: 2 }} />
              {b.label}
            </div>
          ))}
          <div style={{ marginTop: 3, color: "#888888" }}>Zoom in to load roads</div>
        </div>
      )}
    </div>
  );
}
