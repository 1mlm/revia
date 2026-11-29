'use client';
import dynamic from 'next/dynamic';
export type { MapPoint, MapProps } from './Map';
const LazyMap = dynamic(() => import('./Map'), { ssr: false, loading: () => <div className="flex h-72 items-center justify-center rounded-2xl bg-muted text-muted-foreground">Loading map…</div> });
export default LazyMap;
