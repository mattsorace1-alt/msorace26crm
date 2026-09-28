"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { APIProvider, Map, InfoWindow, useMap } from "@vis.gl/react-google-maps";
import type { DealPoint, ExchangePoint, ContactPoint } from "./PropertyMap";
import { ACTIVE_EXCHANGE_COLOR, UPCOMING_EXCHANGE_COLOR } from "./PropertyMap";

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
  | null;

// Property headline format used everywhere a property is the headline:
// "{tenant} - {address}" bold, Property Description underneath.
function dealHeadline(p: DealPoint) {
  return `${p.tenant || "Untitled"} - ${p.address || [p.city, p.state].filter(Boolean).join(", ") || "No address"}`;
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

export default function GoogleDealsMap({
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
  const [selected, setSelected] = useState<Selected>(null);
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string;

  const dealPoints = deals.filter((d): d is DealPoint & { lat: number; lng: number } => typeof d.lat === "number" && typeof d.lng === "number");
  const exchangePoints = exchanges.filter((e): e is ExchangePoint & { lat: number; lng: number } => typeof e.lat === "number" && typeof e.lng === "number");
  const contactPoints = contacts.filter((c): c is ContactPoint & { lat: number; lng: number } => typeof c.lat === "number" && typeof c.lng === "number");
  const allPoints = [...dealPoints, ...exchangePoints, ...contactPoints].map((p) => ({ lat: p.lat, lng: p.lng }));

  const selectedPoint =
    (selectedId && dealPoints.find((p) => p._id === selectedId)) ||
    (selectedId && exchangePoints.find((p) => p._id === selectedId)) ||
    (selectedId && contactPoints.find((p) => p._id === selectedId)) ||
    null;

  useEffect(() => {
    if (!selectedId || !selectedPoint) return;
    if (dealPoints.some((p) => p._id === selectedId)) setSelected({ kind: "deal", point: selectedPoint as DealPoint });
    else if (exchangePoints.some((p) => p._id === selectedId)) setSelected({ kind: "exchange", point: selectedPoint as ExchangePoint });
    else if (contactPoints.some((p) => p._id === selectedId)) setSelected({ kind: "contact", point: selectedPoint as ContactPoint });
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
          style={{ width: "100%", height: "420px", borderRadius: "10px" }}
        >
          <FitBounds points={allPoints} skip={!!selectedId} />
          <PanToSelected point={selectedPoint ? { lat: selectedPoint.lat, lng: selectedPoint.lng } : null} />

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

          {selected && (
            <InfoWindow
              position={{ lat: selected.point.lat as number, lng: selected.point.lng as number }}
              onCloseClick={() => setSelected(null)}
            >
              {selected.kind === "deal" && (
                <div style={{ fontSize: 13 }}>
                  <div style={{ fontWeight: 600 }}>{dealHeadline(selected.point)}</div>
                  {selected.point.property && <div style={{ color: "#64748b" }}>{selected.point.property}</div>}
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
            </InfoWindow>
          )}
        </Map>
      </div>
    </APIProvider>
  );
}
