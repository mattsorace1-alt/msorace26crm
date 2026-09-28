"use client";

import { useEffect, useRef } from "react";
import { Map as MapLibreMap, Marker, Popup, NavigationControl, LngLatBounds } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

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

// Property headline format used everywhere a property is the headline
// (map popup, map list, Properties table): "{tenant} - {address}" bold,
// with the Property Description underneath.
function dealHeadlineHtml(p: DealPoint) {
  const bold = `${p.tenant || "Untitled"} - ${p.address || [p.city, p.state].filter(Boolean).join(", ") || "No address"}`;
  return `<div style="font-size:13px;font-weight:600;">${escapeHtml(bold)}</div>${
    p.property ? `<div style="font-size:12px;color:#64748b;">${escapeHtml(p.property)}</div>` : ""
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
  return el;
}

export default function PropertyMap({
  deals,
  exchanges = [],
  contacts = [],
  selectedId,
}: {
  deals: DealPoint[];
  exchanges?: ExchangePoint[];
  contacts?: ContactPoint[];
  selectedId?: string | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const markerByIdRef = useRef<Map<string, Marker>>(new Map());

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

      // Only auto-fit to every point when nothing is individually selected —
      // once the broker picks one item from the list, its own effect below
      // owns the camera instead (fitBounds would immediately zoom back out).
      if (!selectedId) {
        const all = [...dealPoints, ...exchangePoints, ...contactPoints];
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

  return <div ref={containerRef} style={{ height: "420px", width: "100%", borderRadius: "10px" }} />;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
