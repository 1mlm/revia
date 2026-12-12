import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { km, kmToPolyline, normPlace, shortestRail } from '@/lib/geo';

const geo = JSON.parse(readFileSync('data/morocco.json', 'utf8'));
const stations = geo.stations.map(([id, name, , lat, lon]: [string, string, string, number, number]) => ({ id, name, lat, lon }));
const byId = Object.fromEntries(stations.map((s: { id: string }) => [s.id, s]));
const edges = geo.rail.map(([a, b, line]: [string, string, string]) => ({ a, b, line, km: km(byId[a], byId[b]) }));

describe('km', () => {
  it('measures Rabat to Casablanca at about 87 km', () => {
    const d = km({ lat: 34.0209, lon: -6.8416 }, { lat: 33.5731, lon: -7.5898 });
    expect(d).toBeGreaterThan(80); expect(d).toBeLessThan(95);
  });
});
describe('kmToPolyline', () => {
  it('is 0 for a point on the route', () => { expect(kmToPolyline({ lat: 34, lon: -6.5 }, [[34, -7], [34, -6]])).toBeLessThan(0.01); });
});
describe('normPlace', () => {
  it('turns "Gare de Kénitra" into "kenitra"', () => { expect(normPlace('Gare de Kénitra')).toBe('kenitra'); });
});
describe('shortestRail', () => {
  it('routes Tanger Ville to Rabat Agdal through Kénitra on the real ONCF network', () => {
    const r = shortestRail(stations, edges, 'tanger-ville', 'rabat-agdal');
    expect(r?.stops).toContain('kenitra');
    expect(r?.stops[0]).toBe('tanger-ville');
  });
  it('returns null for an unknown station', () => { expect(shortestRail(stations, edges, 'tanger-ville', 'nowhere')).toBeNull(); });
});
