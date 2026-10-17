'use client';
import { useEffect, useState } from 'react';
import { api } from './api';
export type RefData = {
  tileUrl: string; cities: { id: string; name: string; region: string; lat: number; lon: number }[];
  stations: { id: string; name: string; cityId: string; lat: number; lon: number }[]; rail: { line: string; km: number; coords: [number, number][] }[];
  points: { id: string; name: string; type: string; cityId: string; stationId: string | null; lat: number; lon: number; hours: string; openNow: boolean; venueName: string | null; km?: number }[];
  categories: { id: string; label: string; fee: number }[];
};
let cache: RefData | null = null;
/** Public reference data (cities, stations, rail, REVIA Points, categories). */
export function useReference() {
  const [d, setD] = useState<RefData | null>(cache);
  useEffect(() => { if (!cache) api<RefData>('/api/geo/reference').then(r => { cache = r; setD(r); }).catch(() => {}); }, []);
  return d;
}
