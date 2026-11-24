// Shared Nominatim (OpenStreetMap) client. It's a free, shared, rate-limited
// service that routinely takes 1-2s and intermittently returns 429/503 — so
// every call here gets a hard timeout (a hung request used to leave the
// address dropdown stuck on "Searching..." forever) and a retry on the
// transient failures. Callers are told *why* a lookup came back empty so a
// rate-limit can't masquerade as "no such address".

import { STATE_NAME_TO_CODE } from "./constants";

type ReverseAddress = {
  house_number?: string;
  road?: string;
  city?: string;
  town?: string;
  village?: string;
  hamlet?: string;
  suburb?: string;
  state?: string;
  postcode?: string;
};
export type ReverseResult = { display_name: string; address?: ReverseAddress };

// "123 Main St, Springfield, IL 62704" from a /reverse result — falls back
// to the raw display_name (Nominatim's own full comma-separated string)
// when the structured address fields don't resolve to a street-level match
// (open land, a spot with no addressed building yet, etc.), so a flagged
// site always gets *something* readable instead of nothing.
export function formatReverseAddress(result: ReverseResult): string {
  const a = result.address;
  if (!a) return result.display_name;
  const street = [a.house_number, a.road].filter(Boolean).join(" ");
  const city = a.city || a.town || a.village || a.hamlet || a.suburb || "";
  const stateAbbr = STATE_NAME_TO_CODE[(a.state || "").toLowerCase()] || a.state || "";
  const cityStateZip = [city, [stateAbbr, a.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const formatted = [street, cityStateZip].filter(Boolean).join(", ");
  return formatted || result.display_name;
}

const SEARCH_ENDPOINT = "https://nominatim.openstreetmap.org/search";
const REVERSE_ENDPOINT = "https://nominatim.openstreetmap.org/reverse";
const TIMEOUT_MS = 8000;
const RETRY_DELAYS = [600, 1500];

export type NominatimOutcome<T> =
  | { ok: true; results: T[] }
  | { ok: false; reason: "timeout" | "rate-limited" | "error" };

export type NominatimOneOutcome<T> =
  | { ok: true; result: T }
  | { ok: false; reason: "timeout" | "rate-limited" | "error" };

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

// Shared retry/timeout loop — `search` and `reverse` only differ in which
// endpoint they hit and whether the response is a list or a single object.
async function fetchWithRetry(
  endpoint: string,
  params: Record<string, string>,
  opts: { signal?: AbortSignal } = {}
): Promise<{ ok: true; json: any } | { ok: false; reason: "timeout" | "rate-limited" | "error" }> {
  const qs = new URLSearchParams({ format: "json", ...params }).toString();
  let lastReason: "timeout" | "rate-limited" | "error" = "error";

  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    // Caller gave up (newer keystroke, unmount) — stop without another try.
    if (opts.signal?.aborted) return { ok: false, reason: "error" };

    const timer = new AbortController();
    const timeoutId = setTimeout(() => timer.abort(), TIMEOUT_MS);
    const onOuterAbort = () => timer.abort();
    opts.signal?.addEventListener("abort", onOuterAbort);

    try {
      const res = await fetch(`${endpoint}?${qs}`, {
        headers: { "Accept-Language": "en" },
        signal: timer.signal,
      });
      if (res.ok) return { ok: true, json: await res.json() };
      // 429/503 are Nominatim shedding load — worth another go. A 4xx that
      // isn't a rate limit won't improve on retry.
      lastReason = res.status === 429 ? "rate-limited" : "error";
      if (res.status !== 429 && res.status < 500) return { ok: false, reason: lastReason };
    } catch {
      lastReason = opts.signal?.aborted ? "error" : "timeout";
      if (opts.signal?.aborted) return { ok: false, reason: "error" };
    } finally {
      clearTimeout(timeoutId);
      opts.signal?.removeEventListener("abort", onOuterAbort);
    }

    if (attempt < RETRY_DELAYS.length) await sleep(RETRY_DELAYS[attempt]);
  }

  return { ok: false, reason: lastReason };
}

export async function nominatimSearch<T = any>(
  params: Record<string, string>,
  opts: { signal?: AbortSignal } = {}
): Promise<NominatimOutcome<T>> {
  const res = await fetchWithRetry(SEARCH_ENDPOINT, params, opts);
  return res.ok ? { ok: true, results: res.json as T[] } : res;
}

// Coordinates -> address, the reverse of nominatimSearch. Used for a spot
// flagged straight off the map (only lat/lng is known at that point) so it
// can be databased as a real street address instead of a bare coordinate.
export async function nominatimReverse<T = any>(
  lat: number,
  lng: number,
  opts: { signal?: AbortSignal } = {}
): Promise<NominatimOneOutcome<T>> {
  const res = await fetchWithRetry(REVERSE_ENDPOINT, { lat: String(lat), lon: String(lng), addressdetails: "1" }, opts);
  if (!res.ok) return res;
  // Nominatim's /reverse returns {error: "..."} with a 200 status when no
  // address resolves for the point (open water, etc.) — that's a real "no
  // address", not a transient failure, so it's surfaced as such rather than
  // retried.
  if (res.json?.error) return { ok: false, reason: "error" };
  return { ok: true, result: res.json as T };
}
