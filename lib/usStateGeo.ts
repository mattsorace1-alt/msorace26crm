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

// Expands one `geography` entry (a state code, a region name, or
// "National") into the set of 2-letter state codes it covers.
export function expandGeographyEntry(entry: string): string[] {
  if (entry === "National") return ALL_STATE_ABBRS;
  if (REGION_TO_STATES[entry]) return REGION_TO_STATES[entry];
  if (ALL_STATE_ABBRS.includes(entry)) return [entry];
  return [];
}
