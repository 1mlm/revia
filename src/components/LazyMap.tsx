'use client';
import dynamic from 'next/dynamic';
export type { MapPoint, MapProps } from './Map';
const LazyMap = dynamic(() => import('./Map'), { ssr: false, loading: () => <div className="rvmap" style={{ height: 420, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--mut)' }}>Loading map…</div> });
export default LazyMap;
