type LatLon = { lat: number; lon: number };
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function getDistanceKm(a: LatLon, b: LatLon) {
  const haversine = Math.sin(toRadians(b.lat - a.lat) / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(toRadians(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(haversine));
}
