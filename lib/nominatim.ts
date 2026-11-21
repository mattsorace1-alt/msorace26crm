// Shared Nominatim (OpenStreetMap) client. It's a free, shared, rate-limited
// service that routinely takes 1-2s and intermittently returns 429/503 — so
// every call here gets a hard timeout (a hung request used to leave the
// address dropdown stuck on "Searching..." forever) and a retry on the
// transient failures. Callers are told *why* a lookup came back empty so a
// rate-limit can't masquerade as "no such address".

const ENDPOINT = "https://nominatim.openstreetmap.org/search";
const TIMEOUT_MS = 8000;
const RETRY_DELAYS = [600, 1500];

export type NominatimOutcome<T> =
  | { ok: true; results: T[] }
  | { ok: false; reason: "timeout" | "rate-limited" | "error" };

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function nominatimSearch<T = any>(
  params: Record<string, string>,
  opts: { signal?: AbortSignal } = {}
): Promise<NominatimOutcome<T>> {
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
      const res = await fetch(`${ENDPOINT}?${qs}`, {
        headers: { "Accept-Language": "en" },
        signal: timer.signal,
      });
      if (res.ok) return { ok: true, results: (await res.json()) as T[] };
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
