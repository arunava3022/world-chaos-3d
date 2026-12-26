// Read decimal degrees or coordinates embedded in a full Maps URL locally.
// Prefer a selected place (!3d, !4d) to the viewport center (@).
export function parseLocation(text) {
  let source = text.trim();
  if (/^https?:\/\//i.test(source)) {
    try {
      source = decodeURIComponent(source);
    } catch {
      return null;
    }
    const pair =
      source.match(/!3d([-+\d.]+)!4d([-+\d.]+)/) ||
      source.match(/(?:@|[?&](?:query|q|center)=)([-+\d.]+),\s*([-+\d.]+)/i) ||
      source.match(/\/(?:place|search)\/([-+\d.]+),\s*([-+\d.]+)/i);
    if (!pair) return null;
    source = pair[1] + ',' + pair[2];
  }
  const values = source.match(/^([+-]?\d+(?:\.\d+)?)\s*°?\s*,\s*([+-]?\d+(?:\.\d+)?)\s*°?$/);
  if (!values) return null;
  const lat = Number(values[1]),
    lon = Number(values[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
