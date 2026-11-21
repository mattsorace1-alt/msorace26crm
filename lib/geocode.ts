import { nominatimSearch } from "./nominatim";

// Used to drop a map pin when a record's city/state is set. Goes through
// the shared client so a slow or rate-limited lookup retries instead of
// silently leaving the record unmapped.
export async function geocodeCityState(city: string, state: string): Promise<{ lat: number; lng: number } | null> {
  if (!city && !state) return null;
  const query = [city, state, "USA"].filter(Boolean).join(", ");
  const outcome = await nominatimSearch<{ lat: string; lon: string }>({ limit: "1", q: query });
  if (!outcome.ok || !outcome.results[0]) return null;
  const hit = outcome.results[0];
  return { lat: parseFloat(hit.lat), lng: parseFloat(hit.lon) };
}
