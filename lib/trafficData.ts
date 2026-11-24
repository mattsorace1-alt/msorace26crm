// Free, public vehicle traffic counts (AADT — Annual Average Daily Traffic)
// from the federal FHWA HPMS program, the same national dataset every state
// DOT submits its own counts into — one consistent schema for the whole
// country, no API key, no login. Used to paint a red (busy) -> green
// (quiet) overlay on retail corridors, toggled on from the property maps.
export type TrafficSegment = {
  id: string;
  path: { lat: number; lng: number }[];
  aadt: number;
};

type Bounds = { north: number; south: number; east: number; west: number };

const HPMS_YEAR = 2022;

// Rough bounding boxes [minLng, minLat, maxLng, maxLat] — only used to
// decide which state HPMS feature services are worth querying for the
// current map view, so they don't need to be pixel-perfect.
const STATE_BBOX: Record<string, [number, number, number, number]> = {
  AL: [-88.5, 30.1, -84.9, 35.0],
  AK: [-179.2, 51.2, 179.8, 71.5],
  AZ: [-114.8, 31.3, -109.0, 37.0],
  AR: [-94.6, 33.0, -89.6, 36.5],
  CA: [-124.5, 32.5, -114.1, 42.0],
  CO: [-109.1, 36.9, -102.0, 41.0],
  CT: [-73.8, 40.9, -71.8, 42.1],
  DE: [-75.8, 38.4, -75.0, 39.9],
  FL: [-87.7, 24.4, -79.9, 31.1],
  GA: [-85.7, 30.3, -80.8, 35.0],
  HI: [-160.3, 18.9, -154.8, 22.3],
  ID: [-117.3, 41.9, -111.0, 49.0],
  IL: [-91.6, 36.9, -87.0, 42.6],
  IN: [-88.1, 37.7, -84.8, 41.8],
  IA: [-96.7, 40.3, -90.1, 43.6],
  KS: [-102.1, 36.9, -94.6, 40.1],
  KY: [-89.6, 36.4, -81.9, 39.2],
  LA: [-94.1, 28.9, -88.8, 33.1],
  ME: [-71.1, 42.9, -66.9, 47.5],
  MD: [-79.5, 37.9, -75.0, 39.8],
  MA: [-73.6, 41.2, -69.9, 42.9],
  MI: [-90.5, 41.6, -82.1, 48.3],
  MN: [-97.3, 43.4, -89.5, 49.4],
  MS: [-91.7, 30.1, -88.0, 35.0],
  MO: [-95.8, 36.0, -89.1, 40.6],
  MT: [-116.1, 44.3, -104.0, 49.0],
  NE: [-104.1, 39.9, -95.3, 43.1],
  NV: [-120.0, 35.0, -114.0, 42.0],
  NH: [-72.6, 42.7, -70.6, 45.3],
  NJ: [-75.6, 38.9, -73.9, 41.4],
  NM: [-109.1, 31.3, -103.0, 37.0],
  NY: [-79.8, 40.5, -71.8, 45.0],
  NC: [-84.4, 33.8, -75.4, 36.6],
  ND: [-104.1, 45.9, -96.6, 49.0],
  OH: [-84.9, 38.4, -80.5, 42.0],
  OK: [-103.0, 33.6, -94.4, 37.0],
  OR: [-124.6, 42.0, -116.5, 46.3],
  PA: [-80.6, 39.7, -74.7, 42.3],
  RI: [-71.9, 41.1, -71.1, 42.0],
  SC: [-83.4, 32.0, -78.5, 35.2],
  SD: [-104.1, 42.5, -96.4, 45.9],
  TN: [-90.3, 35.0, -81.6, 36.7],
  TX: [-106.7, 25.8, -93.5, 36.5],
  UT: [-114.1, 37.0, -109.0, 42.0],
  VT: [-73.4, 42.7, -71.5, 45.0],
  VA: [-83.7, 36.5, -75.2, 39.5],
  WA: [-124.8, 45.5, -116.9, 49.0],
  WV: [-82.6, 37.2, -77.7, 40.6],
  WI: [-92.9, 42.5, -86.8, 47.1],
  WY: [-111.1, 41.0, -104.1, 45.0],
  DC: [-77.1, 38.8, -76.9, 39.0],
};

function statesIntersecting(b: Bounds): string[] {
  return Object.entries(STATE_BBOX)
    .filter(([, [minLng, minLat, maxLng, maxLat]]) => !(maxLng < b.west || minLng > b.east || maxLat < b.south || minLat > b.north))
    .map(([abbr]) => abbr);
}

type EsriFeature = { attributes?: Record<string, unknown>; geometry?: { paths?: number[][][] } };
type EsriResponse = { features?: EsriFeature[] };

async function fetchStateTraffic(stateAbbr: string, b: Bounds, signal?: AbortSignal): Promise<TrafficSegment[]> {
  const url = `https://geo.dot.gov/server/rest/services/Hosted/HPMS_FULL_${stateAbbr}_${HPMS_YEAR}/FeatureServer/0/query`;
  const geometry = JSON.stringify({ xmin: b.west, ymin: b.south, xmax: b.east, ymax: b.north, spatialReference: { wkid: 4326 } });
  const params = new URLSearchParams({
    f: "json",
    geometry,
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "aadt",
    outSR: "4326",
    returnGeometry: "true",
    resultRecordCount: "3000",
  });
  const res = await fetch(`${url}?${params.toString()}`, { signal });
  if (!res.ok) return [];
  const data: EsriResponse = await res.json();
  const out: TrafficSegment[] = [];
  (data.features ?? []).forEach((f, i) => {
    const aadt = f.attributes?.aadt;
    const paths = f.geometry?.paths;
    if (typeof aadt !== "number" || !paths?.length) return;
    paths.forEach((path, j) => {
      out.push({
        id: `${stateAbbr}-${i}-${j}`,
        path: path.map(([lng, lat]) => ({ lat, lng })),
        aadt,
      });
    });
  });
  return out;
}

// Below this zoom the view spans too much ground for a per-road-segment
// overlay to mean anything visually (and the query would be enormous) — the
// toggle stays on, it just doesn't render until the broker zooms in further.
export const TRAFFIC_MIN_ZOOM = 9;

export async function fetchTrafficSegments(bounds: Bounds, signal?: AbortSignal): Promise<TrafficSegment[]> {
  const states = statesIntersecting(bounds);
  if (!states.length) return [];
  const results = await Promise.all(states.map((s) => fetchStateTraffic(s, bounds, signal).catch(() => [])));
  return results.flat();
}

// Red (busy) -> orange -> yellow -> green (quiet), bucketed by AADT.
export function trafficColor(aadt: number): string {
  if (aadt >= 40000) return "#C62828";
  if (aadt >= 25000) return "#EF6C00";
  if (aadt >= 15000) return "#F9A825";
  if (aadt >= 7000) return "#9E9D24";
  return "#2E7D32";
}
