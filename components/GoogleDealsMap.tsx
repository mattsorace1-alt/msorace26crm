"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { APIProvider, Map, InfoWindow, useMap } from "@vis.gl/react-google-maps";
import type { DealPoint, ExchangePoint, ContactPoint, FlagPoint } from "./PropertyMap";
import { ACTIVE_EXCHANGE_COLOR, UPCOMING_EXCHANGE_COLOR } from "./PropertyMap";
import { dealTitle } from "@/lib/dealDisplay";
import { fetchTrafficSegments, trafficColor, TRAFFIC_MIN_ZOOM } from "@/lib/trafficData";
import TrafficToggle from "./TrafficToggle";

const STAGE_HEX: Record<string, string> = {
  "Selling Soon": "#7A8AA3",
  "BOV/Proposal": "#2E5D91",
  "Listed - On Market": "#2E5D91",
  "Negotiating LOI": "#96601A",
  "Negotiating PSA": "#96601A",
  "Under Contract": "#276350",
  "Under Contract - Non-Refundable": "#276350",
};
const CONTACT_COLOR = "#334155";

type Selected =
  | { kind: "deal"; point: DealPoint }
  | { kind: "exchange"; point: ExchangePoint }
  | { kind: "contact"; point: ContactPoint }
  | { kind: "flag"; point: FlagPoint }
  | null;

// Property headline format used everywhere a property is the headline:
// "{tenant} - {address}" bold, Property Description underneath.
function dealHeadline(p: DealPoint) {
  return `${dealTitle(p)} - ${p.address || [p.city, p.state].filter(Boolean).join(", ") || "No address"}`;
}

function FitBounds({ points, skip }: { points: Array<{ lat: number; lng: number }>; skip?: boolean }) {
  const map = useMap();
  useEffect(() => {
    // Skipped once something's individually selected — that has its own
    // camera control below, and fitBounds would immediately zoom back out.
    if (!map || !points.length || typeof google === "undefined" || skip) return;
    if (points.length === 1) {
      map.setCenter(points[0]);
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, JSON.stringify(points), skip]);
  return null;
}

// Pans/zooms to whichever point was picked from the list below the map.
function PanToSelected({ point }: { point: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !point) return;
    map.panTo(point);
    map.setZoom(15);
  }, [map, point?.lat, point?.lng]);
  return null;
}

// Classic (raster-compatible, no WebGL) colored-dot marker — avoids the
// vector-map/WebGL dependency that AdvancedMarker + mapId require, which
// can hang or fail to paint on locked-down/virtualized machines.
function ClassicMarker({
  position,
  color,
  scale = 8,
  onClick,
}: {
  position: { lat: number; lng: number };
  color: string;
  scale?: number;
  onClick?: () => void;
}) {
  const map = useMap();
  const markerRef = useRef<google.maps.Marker | null>(null);

  useEffect(() => {
    if (!map || typeof google === "undefined") return;
    const marker = new google.maps.Marker({
      position,
      map,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        fillColor: color,
        fillOpacity: 1,
        strokeColor: "#14181C",
        strokeWeight: 2,
        scale,
      },
    });
    markerRef.current = marker;
    const listener = onClick ? marker.addListener("click", onClick) : null;
    return () => {
      listener?.remove();
      marker.setMap(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, position.lat, position.lng, color, scale]);

  return null;
}

// Default teardrop pin (no custom icon) — deliberately distinct from the
// small flat ClassicMarker dots used for structured records, so a flagged
// site reads as "unprocessed, come back to this" at a glance.
function FlagMarker({ position, onClick }: { position: { lat: number; lng: number }; onClick?: () => void }) {
  const map = useMap();
  const markerRef = useRef<google.maps.Marker | null>(null);

  useEffect(() => {
    if (!map || typeof google === "undefined") return;
    const marker = new google.maps.Marker({ position, map, zIndex: 1000 });
    markerRef.current = marker;
    const listener = onClick ? marker.addListener("click", onClick) : null;
    return () => {
      listener?.remove();
      marker.setMap(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, position.lat, position.lng]);

  return null;
}

// Free FHWA traffic-count overlay (see lib/trafficData.ts) — drawn as plain
// Polylines re-fetched for whatever's currently in view on each "idle"
// (pan/zoom settled) event, not loaded all at once up front.
function TrafficLayer({ on }: { on: boolean }) {
  const map = useMap();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const fetchSeq = useRef(0);

  useEffect(() => {
    if (!map || typeof google === "undefined") return;

    function clear() {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    }

    async function refresh() {
      if (!on) return;
      if ((map!.getZoom() ?? 0) < TRAFFIC_MIN_ZOOM) {
        clear();
        return;
      }
      const bounds = map!.getBounds();
      if (!bounds) return;
      const ne = bounds.getNorthEast();
      const sw = bounds.getSouthWest();
      const seq = ++fetchSeq.current;
      const segments = await fetchTrafficSegments({ north: ne.lat(), south: sw.lat(), east: ne.lng(), west: sw.lng() });
      if (seq !== fetchSeq.current) return; // superseded by a newer pan/zoom before this resolved
      clear();
      polylinesRef.current = segments.map(
        (s) =>
          new google.maps.Polyline({
            path: s.path,
            map: map!,
            strokeColor: trafficColor(s.aadt),
            strokeOpacity: 0.85,
            strokeWeight: 3,
          })
      );
    }

    if (!on) {
      clear();
      return;
    }
    refresh();
    const listener = map.addListener("idle", refresh);
    return () => {
      listener.remove();
      clear();
    };
  }, [map, on]);

  return null;
}

export default function GoogleDealsMap({
  deals,
  exchanges = [],
  contacts = [],
  flags = [],
  selectedId,
  onCreateFlag,
  onRemoveFlag,
  onOpenFlag,
}: {
  deals: DealPoint[];
  exchanges?: ExchangePoint[];
  contacts?: ContactPoint[];
  flags?: FlagPoint[];
  selectedId?: string | null;
  onCreateFlag?: (point: { lat: number; lng: number; desc: string }) => void;
  onRemoveFlag?: (id: string) => void;
  onOpenFlag?: (id: string) => void;
}) {
  const [selected, setSelected] = useState<Selected>(null);
  const [draftFlag, setDraftFlag] = useState<{ lat: number; lng: number } | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [trafficOn, setTrafficOn] = useState(false);
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string;

  const dealPoints = deals.filter((d): d is DealPoint & { lat: number; lng: number } => typeof d.lat === "number" && typeof d.lng === "number");
  const exchangePoints = exchanges.filter((e): e is ExchangePoint & { lat: number; lng: number } => typeof e.lat === "number" && typeof e.lng === "number");
  const contactPoints = contacts.filter((c): c is ContactPoint & { lat: number; lng: number } => typeof c.lat === "number" && typeof c.lng === "number");
  const allPoints = [...dealPoints, ...exchangePoints, ...contactPoints, ...flags].map((p) => ({ lat: p.lat, lng: p.lng }));

  const selectedPoint =
    (selectedId && dealPoints.find((p) => p._id === selectedId)) ||
    (selectedId && exchangePoints.find((p) => p._id === selectedId)) ||
    (selectedId && contactPoints.find((p) => p._id === selectedId)) ||
    (selectedId && flags.find((p) => p._id === selectedId)) ||
    null;

  useEffect(() => {
    if (!selectedId || !selectedPoint) return;
    if (dealPoints.some((p) => p._id === selectedId)) setSelected({ kind: "deal", point: selectedPoint as DealPoint });
    else if (exchangePoints.some((p) => p._id === selectedId)) setSelected({ kind: "exchange", point: selectedPoint as ExchangePoint });
    else if (contactPoints.some((p) => p._id === selectedId)) setSelected({ kind: "contact", point: selectedPoint as ContactPoint });
    else if (flags.some((p) => p._id === selectedId)) setSelected({ kind: "flag", point: selectedPoint as FlagPoint });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <APIProvider apiKey={apiKey}>
      <div style={{ position: "relative" }}>
        <Map
          defaultCenter={{ lat: 39.5, lng: -98.35 }}
          defaultZoom={4}
          gestureHandling="greedy"
          disableDefaultUI={false}
          zoomControl
          mapTypeControl
          mapTypeControlOptions={{ mapTypeIds: ["roadmap", "satellite", "hybrid", "terrain"] }}
          streetViewControl
          fullscreenControl
          scaleControl
          rotateControl
          style={{ width: "100%", height: "420px", borderRadius: "10px" }}
          onClick={(e) => {
            if (!onCreateFlag || !e.detail.latLng) return;
            setSelected(null);
            setDraftNote("");
            setDraftFlag({ lat: e.detail.latLng.lat, lng: e.detail.latLng.lng });
          }}
        >
          <FitBounds points={allPoints} skip={!!selectedId} />
          <PanToSelected point={selectedPoint ? { lat: selectedPoint.lat, lng: selectedPoint.lng } : null} />
          <TrafficLayer on={trafficOn} />

          {dealPoints.map((p) => (
            <ClassicMarker
              key={p._id}
              position={{ lat: p.lat, lng: p.lng }}
              color={STAGE_HEX[p.stage] ?? "#7A8AA3"}
              onClick={() => setSelected({ kind: "deal", point: p })}
            />
          ))}

          {exchangePoints.map((e) => (
            <ClassicMarker
              key={e._id}
              position={{ lat: e.lat, lng: e.lng }}
              color={e.kind === "active" ? ACTIVE_EXCHANGE_COLOR : UPCOMING_EXCHANGE_COLOR}
              scale={7}
              onClick={() => setSelected({ kind: "exchange", point: e })}
            />
          ))}

          {contactPoints.map((c) => (
            <ClassicMarker
              key={c._id}
              position={{ lat: c.lat, lng: c.lng }}
              color={CONTACT_COLOR}
              scale={5}
              onClick={() => setSelected({ kind: "contact", point: c })}
            />
          ))}

          {flags.map((f) => (
            <FlagMarker
              key={f._id}
              position={{ lat: f.lat, lng: f.lng }}
              onClick={() => { setDraftFlag(null); setSelected({ kind: "flag", point: f }); }}
            />
          ))}

          {draftFlag && (
            <InfoWindow position={draftFlag} onCloseClick={() => setDraftFlag(null)}>
              <div style={{ fontSize: 13, width: 220 }}>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>Flag this spot for later</div>
                <textarea
                  autoFocus
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="What caught your eye? (optional)"
                  rows={2}
                  style={{ width: "100%", fontSize: 13, padding: 4, boxSizing: "border-box", resize: "vertical" }}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                  <button
                    type="button"
                    onClick={() => setDraftFlag(null)}
                    style={{ fontSize: 12, color: "#64748b", background: "none", border: "none", cursor: "pointer" }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateFlag?.({ lat: draftFlag.lat, lng: draftFlag.lng, desc: draftNote.trim() });
                      setDraftFlag(null);
                    }}
                    style={{ fontSize: 12, fontWeight: 600, color: "#fff", background: "#276350", border: "none", borderRadius: 4, padding: "4px 10px", cursor: "pointer" }}
                  >
                    Flag it
                  </button>
                </div>
              </div>
            </InfoWindow>
          )}

          {selected && (
            <InfoWindow
              position={{ lat: selected.point.lat as number, lng: selected.point.lng as number }}
              onCloseClick={() => setSelected(null)}
            >
              {selected.kind === "deal" && (
                <div style={{ fontSize: 13 }}>
                  <div style={{ fontWeight: 600 }}>{dealHeadline(selected.point)}</div>
                  {(() => {
                    const sub = selected.point.tenant === "Multi-Tenant" ? selected.point.tenant : selected.point.property;
                    return sub ? <div style={{ color: "#64748b" }}>{sub}</div> : null;
                  })()}
                  <Link href={`/properties?edit=${selected.point._id}`} style={{ color: "#2E5D91", fontWeight: 600, fontSize: 12 }}>
                    View property &rarr;
                  </Link>
                </div>
              )}
              {selected.kind === "exchange" && (
                <div style={{ fontSize: 13 }}>
                  <div style={{ fontWeight: 600 }}>{selected.point.label}</div>
                  <div style={{ color: "#64748b" }}>{selected.point.kind === "active" ? "Active 1031 Exchange" : "Upcoming 1031 Exchange"}</div>
                </div>
              )}
              {selected.kind === "contact" && (
                <div style={{ fontSize: 13 }}>
                  <div style={{ fontWeight: 600 }}>{selected.point.name}</div>
                  <Link href={`/contacts/${selected.point._id}`} style={{ color: "#2E5D91", fontWeight: 600, fontSize: 12 }}>
                    View contact &rarr;
                  </Link>
                </div>
              )}
              {selected.kind === "flag" && (
                <div style={{ fontSize: 13, width: 200 }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{selected.point.desc}</div>
                  <div style={{ color: "#64748b", fontSize: 12, marginBottom: 6 }}>Flagged to database later</div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    {/* A plain href="/tasks" from inside a map already
                        rendered on the Tasks page just reloads the same
                        route and visibly does nothing — open the task's own
                        edit modal in place when the caller supports it. */}
                    {onOpenFlag ? (
                      <button
                        type="button"
                        onClick={() => { onOpenFlag(selected.point._id); setSelected(null); }}
                        style={{ color: "#2E5D91", fontWeight: 600, fontSize: 12, background: "none", border: "none", cursor: "pointer", padding: 0 }}
                      >
                        Edit task &rarr;
                      </button>
                    ) : (
                      <Link href="/tasks" style={{ color: "#2E5D91", fontWeight: 600, fontSize: 12 }}>
                        Open in Tasks &rarr;
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => { onRemoveFlag?.(selected.point._id); setSelected(null); }}
                      style={{ fontSize: 12, color: "#C0392B", background: "none", border: "none", cursor: "pointer" }}
                    >
                      Done / remove
                    </button>
                  </div>
                </div>
              )}
            </InfoWindow>
          )}
        </Map>
        <TrafficToggle on={trafficOn} onToggle={() => setTrafficOn((v) => !v)} />
      </div>
    </APIProvider>
  );
}
