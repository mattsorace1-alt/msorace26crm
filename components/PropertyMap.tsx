"use client";

import { useEffect, useRef, useState } from "react";
import { Map as MapLibreMap, Marker, Popup, NavigationControl, LngLatBounds, GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { dealTitle } from "@/lib/dealDisplay";
import { fetchTrafficSegments, TRAFFIC_MIN_ZOOM } from "@/lib/trafficData";
import TrafficToggle from "./TrafficToggle";

const TRAFFIC_SOURCE_ID = "traffic-counts";
const TRAFFIC_LAYER_ID = "traffic-counts-lines";

const STAGE_HEX: Record<string, string> = {
  "Selling Soon": "#7A8AA3",
  "BOV/Proposal": "#2E5D91",
  "Listed - On Market": "#2E5D91",
  "Negotiating LOI": "#96601A",
  "Negotiating PSA": "#96601A",
  "Under Contract": "#276350",
  "Under Contract - Non-Refundable": "#276350",
};

export const ACTIVE_EXCHANGE_COLOR = "#7C3AED";
export const UPCOMING_EXCHANGE_COLOR = "#EA580C";
const CONTACT_COLOR = "#334155";

export type DealPoint = {
  _id: string;
  lat?: number;
  lng?: number;
  stage: string;
  address?: string;
  city?: string;
  state?: string;
  property?: string;
  tenant?: string;
};

export type ExchangePoint = {
  _id: string;
  lat?: number;
  lng?: number;
  label: string;
  kind: "active" | "upcoming";
};

export type ContactPoint = {
  _id: string;
  lat?: number;
  lng?: number;
  name: string;
};

// A site noticed while browsing the map, not yet a real property record —
// stored as a lightweight task with lat/lng (see convex/tasks.ts) rather
// than a new table, so it shows up in the Tasks list for free.
export type FlagPoint = {
  _id: string;
  lat: number;
  lng: number;
  desc: string;
};

// Property headline format used everywhere a property is the headline
// (map popup, map list, Properties table): "{tenant} - {address}" bold,
// with the Property Description underneath.
function dealHeadlineHtml(p: DealPoint) {
  const isMultiTenant = p.tenant === "Multi-Tenant";
  const bold = `${dealTitle(p)} - ${p.address || [p.city, p.state].filter(Boolean).join(", ") || "No address"}`;
  const sub = isMultiTenant ? p.tenant : p.property;
  return `<div style="font-size:13px;font-weight:600;">${escapeHtml(bold)}</div>${
    sub ? `<div style="font-size:12px;color:#64748b;">${escapeHtml(sub)}</div>` : ""
  }<a href="/properties?edit=${p._id}" style="font-size:12px;color:#2E5D91;font-weight:600;">View property &rarr;</a>`;
}

function contactHeadlineHtml(c: ContactPoint) {
  return `<div style="font-size:13px;font-weight:600;">${escapeHtml(c.name)}</div><a href="/contacts/${c._id}" style="font-size:12px;color:#2E5D91;font-weight:600;">View contact &rarr;</a>`;
}

function makeMarkerEl(color: string, size = 16) {
  const el = document.createElement("div");
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.borderRadius = "50%";
  el.style.background = color;
  el.style.border = "2px solid #14181C";
  el.style.boxShadow = "0 2px 6px rgba(0,0,0,.5)";
  el.style.cursor = "pointer";
  // Marker elements sit in the same DOM tree as the map container, so a
  // click on one would otherwise bubble up and also fire the map's own
  // click handler (which opens the "flag this spot" popup) — stop it here.
  el.addEventListener("click", (e) => e.stopPropagation());
  return el;
}

// A flag emoji glyph reads as "unprocessed, come back to this" at a glance —
// deliberately distinct from the flat colored dots used for real records.
function makeFlagEl() {
  const el = document.createElement("div");
  el.style.fontSize = "22px";
  el.style.lineHeight = "1";
  el.style.cursor = "pointer";
  el.style.filter = "drop-shadow(0 1px 2px rgba(0,0,0,.6))";
  el.textContent = "🚩";
  el.addEventListener("click", (e) => e.stopPropagation());
  return el;
}

// Small DOM form (textarea + button) built by hand rather than React, since
// this popup is opened imperatively from a raw maplibre click event.
function buildFlagDraftForm(onSubmit: (desc: string) => void, onCancel: () => void): HTMLElement {
  const wrap = document.createElement("div");
  wrap.style.fontSize = "13px";
  wrap.style.width = "200px";

  const title = document.createElement("div");
  title.textContent = "Flag this spot for later";
  title.style.fontWeight = "600";
  title.style.marginBottom = "6px";
  wrap.appendChild(title);

  const textarea = document.createElement("textarea");
  textarea.placeholder = "What caught your eye? (optional)";
  textarea.rows = 2;
  textarea.style.width = "100%";
  textarea.style.fontSize = "13px";
  textarea.style.padding = "4px";
  textarea.style.boxSizing = "border-box";
  textarea.style.resize = "vertical";
  wrap.appendChild(textarea);

  const row = document.createElement("div");
  row.style.display = "flex";
  row.style.justifyContent = "flex-end";
  row.style.gap = "8px";
  row.style.marginTop = "6px";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "Cancel";
  cancelBtn.style.fontSize = "12px";
  cancelBtn.style.color = "#64748b";
  cancelBtn.style.background = "none";
  cancelBtn.style.border = "none";
  cancelBtn.style.cursor = "pointer";
  cancelBtn.addEventListener("click", onCancel);
  row.appendChild(cancelBtn);

  const flagBtn = document.createElement("button");
  flagBtn.type = "button";
  flagBtn.textContent = "Flag it";
  flagBtn.style.fontSize = "12px";
  flagBtn.style.fontWeight = "600";
  flagBtn.style.color = "#fff";
  flagBtn.style.background = "#276350";
  flagBtn.style.border = "none";
  flagBtn.style.borderRadius = "4px";
  flagBtn.style.padding = "4px 10px";
  flagBtn.style.cursor = "pointer";
  flagBtn.addEventListener("click", () => onSubmit(textarea.value.trim()));
  row.appendChild(flagBtn);

  wrap.appendChild(row);
  requestAnimationFrame(() => textarea.focus());
  return wrap;
}

// Built by hand (not .setHTML) so the link can open the task's own edit
// modal in place via a real click listener when the caller provides one —
// a plain href="/tasks" from inside a map that's already rendered on the
// Tasks page just reloads the same route and visibly does nothing.
function buildFlagPopupContent(f: FlagPoint, onOpenFlag?: (id: string) => void): HTMLElement {
  const wrap = document.createElement("div");

  const title = document.createElement("div");
  title.style.fontSize = "13px";
  title.style.fontWeight = "600";
  title.style.maxWidth = "180px";
  title.textContent = f.desc;
  wrap.appendChild(title);

  const sub = document.createElement("div");
  sub.style.fontSize = "12px";
  sub.style.color = "#64748b";
  sub.style.marginBottom = "4px";
  sub.textContent = "Flagged to database later";
  wrap.appendChild(sub);

  const link = document.createElement("a");
  link.href = onOpenFlag ? "#" : "/tasks";
  link.style.fontSize = "12px";
  link.style.color = "#2E5D91";
  link.style.fontWeight = "600";
  link.textContent = "Edit task →";
  if (onOpenFlag) {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      onOpenFlag(f._id);
    });
  }
  wrap.appendChild(link);

  return wrap;
}

export default function PropertyMap({
  deals,
  exchanges = [],
  contacts = [],
  flags = [],
  selectedId,
  onCreateFlag,
  onOpenFlag,
}: {
  deals: DealPoint[];
  exchanges?: ExchangePoint[];
  contacts?: ContactPoint[];
  flags?: FlagPoint[];
  selectedId?: string | null;
  onCreateFlag?: (point: { lat: number; lng: number; desc: string }) => void;
  onOpenFlag?: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const markerByIdRef = useRef<Map<string, Marker>>(new Map());
  const onCreateFlagRef = useRef(onCreateFlag);
  onCreateFlagRef.current = onCreateFlag;
  const onOpenFlagRef = useRef(onOpenFlag);
  onOpenFlagRef.current = onOpenFlag;
  const [trafficOn, setTrafficOn] = useState(false);
  const trafficFetchSeq = useRef(0);

  const dealPoints = deals.filter((d) => typeof d.lat === "number" && typeof d.lng === "number");
  const exchangePoints = exchanges.filter((e) => typeof e.lat === "number" && typeof e.lng === "number");
  const contactPoints = contacts.filter((c) => typeof c.lat === "number" && typeof c.lng === "number");

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    mapRef.current = new MapLibreMap({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [-98.35, 39.5],
      zoom: 3.5,
      attributionControl: { compact: true },
    });
    mapRef.current.addControl(new NavigationControl({ showCompass: false }), "top-right");

    mapRef.current.on("click", (e) => {
      if (!onCreateFlagRef.current) return;
      const { lat, lng } = e.lngLat;
      const popup = new Popup({ closeButton: true, closeOnClick: false })
        .setLngLat(e.lngLat)
        .setDOMContent(
          buildFlagDraftForm(
            (desc) => {
              onCreateFlagRef.current?.({ lat, lng, desc });
              popup.remove();
            },
            () => popup.remove()
          )
        )
        .addTo(mapRef.current!);
    });

    mapRef.current.once("styledata", () => {
      const map = mapRef.current;
      if (!map) return;
      try {
        map.setPaintProperty("background", "background-color", "#F5F5F5");
        map.setPaintProperty("water", "fill-color", "#AADAFF");
        map.setPaintProperty("park", "fill-color", "#C8E6C9");
        map.setPaintProperty("park", "fill-opacity", 0.9);
        map.setPaintProperty("landcover_grass", "fill-color", "#C8E6C9");
      } catch {
        // If OpenFreeMap ever renames a layer, fail quietly and keep the default look.
      }
    });

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Free FHWA traffic-count overlay — a GeoJSON line layer re-fetched for
  // whatever's currently in view (see lib/trafficData.ts), not loaded all
  // at once up front since it's keyed off the live map bounds.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    function removeTrafficLayer() {
      if (map!.getLayer(TRAFFIC_LAYER_ID)) map!.removeLayer(TRAFFIC_LAYER_ID);
      if (map!.getSource(TRAFFIC_SOURCE_ID)) map!.removeSource(TRAFFIC_SOURCE_ID);
    }

    async function refreshTraffic() {
      if (!trafficOn) return;
      const source = map!.getSource(TRAFFIC_SOURCE_ID) as GeoJSONSource | undefined;
      if (!source) return;
      if (map!.getZoom() < TRAFFIC_MIN_ZOOM) {
        source.setData({ type: "FeatureCollection", features: [] });
        return;
      }
      const seq = ++trafficFetchSeq.current;
      const b = map!.getBounds();
      const segments = await fetchTrafficSegments({ north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() });
      if (seq !== trafficFetchSeq.current) return; // superseded by a newer pan/zoom before this resolved
      source.setData({
        type: "FeatureCollection",
        features: segments.map((s) => ({
          type: "Feature",
          properties: { aadt: s.aadt },
          geometry: { type: "LineString", coordinates: s.path.map((p) => [p.lng, p.lat]) },
        })),
      });
    }

    function setup() {
      if (!trafficOn) {
        removeTrafficLayer();
        return;
      }
      if (!map!.getSource(TRAFFIC_SOURCE_ID)) {
        map!.addSource(TRAFFIC_SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map!.addLayer({
          id: TRAFFIC_LAYER_ID,
          type: "line",
          source: TRAFFIC_SOURCE_ID,
          paint: {
            "line-color": ["step", ["get", "aadt"], "#2E7D32", 7000, "#9E9D24", 15000, "#F9A825", 25000, "#EF6C00", 40000, "#C62828"],
            "line-width": 3,
            "line-opacity": 0.85,
          },
        });
      }
      refreshTraffic();
    }

    if (map.isStyleLoaded()) setup();
    else map.once("load", setup);

    map.on("moveend", refreshTraffic);
    return () => {
      map.off("moveend", refreshTraffic);
    };
  }, [trafficOn]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    function render() {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      markerByIdRef.current.clear();

      dealPoints.forEach((p) => {
        const el = makeMarkerEl(STAGE_HEX[p.stage] ?? "#7A8AA3");
        const popup = new Popup({ offset: 12 }).setHTML(dealHeadlineHtml(p));
        const marker = new Marker({ element: el }).setLngLat([p.lng as number, p.lat as number]).setPopup(popup).addTo(map!);
        markersRef.current.push(marker);
        markerByIdRef.current.set(p._id, marker);
      });

      exchangePoints.forEach((e) => {
        const el = makeMarkerEl(e.kind === "active" ? ACTIVE_EXCHANGE_COLOR : UPCOMING_EXCHANGE_COLOR, 14);
        const popup = new Popup({ offset: 12 }).setHTML(
          `<div style="font-size:13px;font-weight:600;">${escapeHtml(e.label)}</div><div style="font-size:12px;color:#64748b;">${
            e.kind === "active" ? "Active 1031 Exchange" : "Upcoming 1031 Exchange"
          }</div>`
        );
        const marker = new Marker({ element: el }).setLngLat([e.lng as number, e.lat as number]).setPopup(popup).addTo(map!);
        markersRef.current.push(marker);
        markerByIdRef.current.set(e._id, marker);
      });

      contactPoints.forEach((c) => {
        const el = makeMarkerEl(CONTACT_COLOR, 10);
        const popup = new Popup({ offset: 12 }).setHTML(contactHeadlineHtml(c));
        const marker = new Marker({ element: el }).setLngLat([c.lng as number, c.lat as number]).setPopup(popup).addTo(map!);
        markersRef.current.push(marker);
        markerByIdRef.current.set(c._id, marker);
      });

      flags.forEach((f) => {
        const el = makeFlagEl();
        const popup = new Popup({ offset: 16 }).setDOMContent(buildFlagPopupContent(f, onOpenFlagRef.current));
        const marker = new Marker({ element: el, anchor: "bottom" }).setLngLat([f.lng, f.lat]).setPopup(popup).addTo(map!);
        markersRef.current.push(marker);
        markerByIdRef.current.set(f._id, marker);
      });

      // Only auto-fit to every point when nothing is individually selected —
      // once the broker picks one item from the list, its own effect below
      // owns the camera instead (fitBounds would immediately zoom back out).
      if (!selectedId) {
        const all = [...dealPoints, ...exchangePoints, ...contactPoints, ...flags];
        if (all.length) {
          const bounds = new LngLatBounds();
          all.forEach((p) => bounds.extend([p.lng as number, p.lat as number]));
          map!.fitBounds(bounds, { padding: 50, maxZoom: 12, duration: 400 });
        }
      }
    }

    if (map.isStyleLoaded()) render();
    else map.once("load", render);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    JSON.stringify(dealPoints.map((p) => [p._id, p.lat, p.lng, p.stage])),
    JSON.stringify(exchangePoints.map((p) => [p._id, p.lat, p.lng, p.kind])),
    JSON.stringify(contactPoints.map((p) => [p._id, p.lat, p.lng])),
    JSON.stringify(flags.map((f) => [f._id, f.lat, f.lng, f.desc])),
  ]);

  // Zoom to (and pop open) whichever point was picked from the list below
  // the map — this runs after the render effect above has (re)built
  // markerByIdRef, so the lookup is guaranteed fresh.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const marker = markerByIdRef.current.get(selectedId);
    if (!marker) return;
    map.flyTo({ center: marker.getLngLat(), zoom: 15, duration: 800 });
    marker.togglePopup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <div style={{ position: "relative" }}>
      <div ref={containerRef} style={{ height: "420px", width: "100%", borderRadius: "10px" }} />
      <TrafficToggle on={trafficOn} onToggle={() => setTrafficOn((v) => !v)} />
    </div>
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
