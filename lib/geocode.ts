export async function geocodeCityState(city: string, state: string): Promise<{ lat: number; lng: number } | null> {
  if (!city && !state) return null;
  try {
    const query = [city, state, "USA"].filter(Boolean).join(", ");
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, { headers: { "Accept-Language": "en" } });
    if (!res.ok) return null;
    const json = await res.json();
    if (json && json[0]) return { lat: parseFloat(json[0].lat), lng: parseFloat(json[0].lon) };
    return null;
  } catch {
    return null;
  }
}
