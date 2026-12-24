// Supports the Buyer Needs heat map (BuyerNeedsMap.tsx). The topojson file
// at public/us-states-10m.json (from the public-domain "us-atlas" project,
// derived from US Census TIGER data — free, no API key, no per-request
// cost) labels each state by its full name, not the 2-letter codes this
// app stores in a buyer need's `geography` field, so this maps between
// them. It also expands each region option (GEOGRAPHY_REGIONS in
// constants.ts) to its member states, so a buyer need tagged "Southeast"
// still lights up the right states on the map instead of being invisible.

export const STATE_NAME_TO_ABBR: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA",
  Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD",
  Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO",
  Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH",
  Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC",
  "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT",
  Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
  "District of Columbia": "DC",
};

// Non-overlapping partition of all 51 US_STATES entries (50 states + DC) —
// a reasonable regional split, not an official standard, good enough for a
// heat map. "National" covers everything, handled separately below.
export const REGION_TO_STATES: Record<string, string[]> = {
  Northeast: ["CT", "ME", "MA", "NH", "RI", "VT"],
  "Mid-Atlantic": ["NY", "NJ", "PA", "DE", "MD", "DC"],
  Southeast: ["VA", "WV", "NC", "SC", "GA", "FL", "AL", "MS", "TN", "KY", "LA", "AR"],
  Midwest: ["OH", "IN", "IL", "MI", "WI", "MN", "IA", "MO", "ND", "SD", "NE", "KS"],
  Southwest: ["TX", "OK", "NM", "AZ"],
  West: ["CO", "UT", "NV", "CA", "WY", "MT", "HI"],
  "Pacific Northwest": ["WA", "OR", "ID", "AK"],
};

const ALL_STATE_ABBRS = Object.values(STATE_NAME_TO_ABBR);

// Approximate label point for each state/DC, in real [longitude, latitude] —
// not a precise geometric centroid, just a point that reads cleanly inside
// the state's shape (e.g. mid-peninsula for FL, lower peninsula for MI, away
// from the panhandle for OK) for placing the 2-letter abbreviation on the
// map. geoAlbersUsa (the map's projection) insets AK/HI from their real
// coordinates the same way it insets the state shapes, so these need no
// special-casing for them.
export const STATE_LABEL_POSITIONS: Record<string, [number, number]> = {
  AL: [-86.8, 32.8], AK: [-152.0, 64.0], AZ: [-111.6, 34.3], AR: [-92.3, 34.9],
  CA: [-119.4, 37.2], CO: [-105.5, 39.0], CT: [-72.7, 41.6], DE: [-75.5, 39.0],
  FL: [-81.6, 28.3], GA: [-83.5, 32.9], HI: [-156.3, 20.6], ID: [-114.6, 44.3],
  IL: [-89.2, 40.0], IN: [-86.3, 39.9], IA: [-93.5, 42.0], KS: [-98.5, 38.5],
  KY: [-85.3, 37.5], LA: [-92.3, 31.0], ME: [-69.2, 45.4], MD: [-77.0, 39.1],
  MA: [-71.8, 42.3], MI: [-84.6, 43.3], MN: [-94.3, 46.3], MS: [-89.7, 32.7],
  MO: [-92.5, 38.5], MT: [-109.5, 47.0], NE: [-99.8, 41.5], NV: [-116.9, 39.3],
  NH: [-71.6, 43.7], NJ: [-74.5, 40.1], NM: [-106.1, 34.4], NY: [-76.0, 42.9],
  NC: [-79.4, 35.5], ND: [-100.5, 47.5], OH: [-82.8, 40.3], OK: [-97.5, 35.6],
  OR: [-120.6, 44.0], PA: [-77.6, 40.9], RI: [-71.5, 41.7], SC: [-80.9, 33.9],
  SD: [-100.3, 44.4], TN: [-86.3, 35.8], TX: [-99.3, 31.5], UT: [-111.6, 39.3],
  VT: [-72.7, 44.0], VA: [-78.8, 37.5], WA: [-120.6, 47.4], WV: [-80.6, 38.7],
  WI: [-89.9, 44.6], WY: [-107.6, 43.0], DC: [-77.0, 38.9],
};

// Expands one `geography` entry (a state code, a region name, or
// "National") into the set of 2-letter state codes it covers.
export function expandGeographyEntry(entry: string): string[] {
  if (entry === "National") return ALL_STATE_ABBRS;
  if (REGION_TO_STATES[entry]) return REGION_TO_STATES[entry];
  if (ALL_STATE_ABBRS.includes(entry)) return [entry];
  return [];
}
