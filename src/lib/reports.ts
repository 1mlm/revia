import 'server-only';
import { reference, railRoute, roadRoute, resolvePlace, kmToPolyline, km } from './geo';
import { CATEGORIES, isDocumentCategory, type Category } from './fees';
import type { LossExtraction } from './ai';

export type LocationInput = {
  locationMode: 'MY_CITY' | 'OTHER_CITY' | 'TRIP' | 'NOT_SURE';
  homeCityId?: string | null; lostCityId?: string | null;
  pinLat?: number | null; pinLon?: number | null; radiusKm?: number | null;
  transport?: 'TRAIN' | 'BUS' | 'TAXI' | 'WALKING' | null;
  origin?: string | null; destination?: string | null; // station id (train) or city id (road), or free text to resolve
};

/** Builds the real route for a trip: ONCF network for trains, OSRM road geometry otherwise. */
export async function buildLocation(l: LocationInput) {
  const ref = await reference();
  const out = {
    locationMode: l.locationMode, homeCityId: l.homeCityId || null, lostCityId: null as string | null, pinLat: null as number | null, pinLon: null as number | null, radiusKm: null as number | null,
    transport: null as string | null, originStationId: null as string | null, destStationId: null as string | null, originCityId: null as string | null, destCityId: null as string | null,
    routeStops: [] as string[], routeGeometry: [] as [number, number][], routeNote: ''
  };
  if (l.locationMode === 'MY_CITY') out.lostCityId = l.homeCityId || l.lostCityId || null;
  if (l.locationMode === 'OTHER_CITY') out.lostCityId = ref.cities.some(c => c.id === l.lostCityId) ? l.lostCityId! : (await resolvePlace(l.lostCityId))?.cityId ?? null;
  if (l.locationMode === 'NOT_SURE' || ((l.locationMode === 'MY_CITY' || l.locationMode === 'OTHER_CITY') && l.pinLat != null)) {
    if (l.pinLat != null && l.pinLon != null) { out.pinLat = l.pinLat; out.pinLon = l.pinLon; out.radiusKm = Math.max(1, Math.min(200, l.radiusKm || 15)); }
  }
  if (l.locationMode === 'TRIP') {
    out.transport = l.transport || 'TRAIN';
    const resolve = async (v?: string | null) => {
      if (!v) return null;
      const st = ref.stations.find(s => s.id === v); if (st) return { stationId: st.id, cityId: st.cityId };
      const c = ref.cities.find(x => x.id === v); if (c) { const p = await resolvePlace(c.name); return { stationId: p?.stationId ?? null, cityId: c.id }; }
      return resolvePlace(v);
    };
    const a = await resolve(l.origin), b = await resolve(l.destination);
    out.originCityId = a?.cityId ?? null; out.destCityId = b?.cityId ?? null;
    if (out.transport === 'TRAIN' && a?.stationId && b?.stationId) {
      out.originStationId = a.stationId; out.destStationId = b.stationId;
      const r = await railRoute(a.stationId, b.stationId);
      if (r) { out.routeStops = r.stops; out.routeGeometry = r.geometry; out.routeNote = `${r.names.join(' → ')} · ${r.km} km · ${r.lines.join(' + ')}`; }
    } else if (a?.cityId && b?.cityId) {
      const ca = ref.cities.find(c => c.id === a.cityId)!, cb = ref.cities.find(c => c.id === b.cityId)!;
      const road = await roadRoute(ca, cb, out.transport === 'WALKING' ? 'foot' : 'driving');
      out.routeGeometry = road.geometry;
      // cities the road passes through (within 8 km), ordered from origin
      const through = ref.cities.filter(c => c.id !== ca.id && c.id !== cb.id && kmToPolyline(c, road.geometry) <= 8).sort((x, y) => km(ca, x) - km(ca, y)).map(c => c.id);
      out.routeStops = [ca.id, ...through, cb.id];
      out.routeNote = `${[ca, ...through.map(id => ref.cities.find(c => c.id === id)!), cb].map(c => c.name).join(' → ')} · ${road.km} km by road${road.source === 'straight-line' ? ' (approximate: routing service unreachable)' : ''}`;
    }
  }
  return out;
}

/** Merge AI-extracted fields with what the person typed in the form (the form wins). */
export function mergeFields(form: { category?: string | null; colour?: string | null; brand?: string | null; marks?: string[] }, x?: LossExtraction | null) {
  const cat = (form.category && CATEGORIES.includes(form.category as Category) ? form.category : x?.category) || null;
  return {
    category: cat, colour: form.colour || x?.colour || null, brand: form.brand || x?.brand || null,
    distinctiveMarks: [...new Set([...(form.marks || []), ...(x?.distinctive_marks || [])].map(s => s.trim()).filter(Boolean))].slice(0, 8),
    isDocument: isDocumentCategory(cat) || !!x?.is_document
  };
}

export const reportCode = () => `LR-${Date.now().toString(36).toUpperCase().slice(-5)}${Math.floor(Math.random() * 36).toString(36).toUpperCase()}`;
