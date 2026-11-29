'use client';
import { MapContainer, TileLayer, CircleMarker, Polyline, Circle, Tooltip, Popup, useMap, useMapEvents } from 'react-leaflet';
import { useEffect } from 'react';
import type { LatLngBoundsExpression, LatLngExpression } from 'leaflet';

export type MapPoint = { id: string; lat: number; lon: number; color?: string; radius?: number; label?: string; popup?: React.ReactNode; onClick?: () => void };
export type MapProps = {
  tileUrl?: string; height?: number | string; center?: [number, number]; zoom?: number;
  points?: MapPoint[]; lines?: { coords: [number, number][]; color?: string; weight?: number; dash?: string; opacity?: number }[];
  circles?: { lat: number; lon: number; radiusKm: number; color?: string }[]; heat?: { lat: number; lon: number; n: number }[];
  fit?: [number, number][]; onClick?: (lat: number, lon: number) => void;
};
function Fit({ fit }: { fit?: [number, number][] }) {
  const map = useMap();
  const key = JSON.stringify(fit);
  useEffect(() => { if (fit && fit.length > 1) map.fitBounds(fit as LatLngBoundsExpression, { padding: [30, 30], maxZoom: 13 }); else if (fit?.length === 1) map.setView(fit[0] as LatLngExpression, 12); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
function Click({ onClick }: { onClick?: (lat: number, lon: number) => void }) { useMapEvents({ click: e => onClick?.(e.latlng.lat, e.latlng.lng) }); return null; }

/** Leaflet + OpenStreetMap tiles. Only REVIA Points, routes and the user's own pins are ever drawn: never found items. */
export default function RMap({ tileUrl, height = 420, center = [32.2, -6.6], zoom = 5, points = [], lines = [], circles = [], heat = [], fit, onClick }: MapProps) {
  return (
    <div className="relative isolate z-0 overflow-hidden rounded-2xl border" style={{ height }}>
      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer url={tileUrl || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'} attribution='&copy; OpenStreetMap contributors' maxZoom={19} />
        {lines.map((l, i) => <Polyline key={i} positions={l.coords} pathOptions={{ color: l.color || '#0F766E', weight: l.weight || 4, dashArray: l.dash, opacity: l.opacity ?? 0.9 }} />)}
        {circles.map((c, i) => <Circle key={i} center={[c.lat, c.lon]} radius={c.radiusKm * 1000} pathOptions={{ color: c.color || '#D9A441', fillOpacity: 0.12, weight: 2 }} />)}
        {heat.map((h, i) => <Circle key={`h${i}`} center={[h.lat, h.lon]} radius={4000 + h.n * 1500} pathOptions={{ color: '#E5484D', stroke: false, fillOpacity: Math.min(0.55, 0.15 + h.n * 0.05) }}><Tooltip>{h.n} reports</Tooltip></Circle>)}
        {points.map(p => (
          <CircleMarker key={p.id} center={[p.lat, p.lon]} radius={p.radius || 9} pathOptions={{ color: '#fff', weight: 3, fillColor: p.color || '#0F766E', fillOpacity: 1 }} eventHandlers={p.onClick ? { click: p.onClick } : undefined}>
            {p.label && <Tooltip>{p.label}</Tooltip>}
            {p.popup && <Popup>{p.popup}</Popup>}
          </CircleMarker>
        ))}
        <Fit fit={fit} /><Click onClick={onClick} />
      </MapContainer>
    </div>
  );
}
