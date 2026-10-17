'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import { useReference } from '@/components/useReference';
import { useApp } from '@/components/Shell';

const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = (x: number) => x * Math.PI / 180, d = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(d));
};

/** Home: the public map shows REVIA Points only. Found items are never listed or plotted anywhere public. */
export default function Home() {
  const ref = useReference();
  const { me, toast } = useApp();
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const home = me?.homeCityId ? ref?.cities.find(c => c.id === me.homeCityId) : undefined;
  const origin = here || home || null;
  const pts = useMemo(() => (ref?.points || []).map(p => ({ ...p, d: origin ? km(origin, p) : null })).sort((a, b) => (a.d ?? 0) - (b.d ?? 0)), [ref, origin]);
  const locate = () => navigator.geolocation?.getCurrentPosition(p => setHere({ lat: p.coords.latitude, lon: p.coords.longitude }), () => toast('Location unavailable', 'Allow location access or set your home city in Profile.', true), { enableHighAccuracy: false, timeout: 8000 });
  const s = pts.find(p => p.id === sel);
  return (
    <div className="col" style={{ gap: 18 }}>
      {!me && <div className="card dark"><div className="row wrap"><div className="grow"><div style={{ fontSize: 26, fontWeight: 800, letterSpacing: -.6 }}>What&apos;s lost in Morocco finds its way home.</div><div style={{ color: '#A9C2BE', marginTop: 6 }}>Report a loss by voice in Darija, French, Arabic or English. Finders drop items at a REVIA Point. Our agent matches them privately, the owner proves it, and a person hands it back.</div></div><Link className="btn" href="/register">Create an account</Link><Link className="btn ghost" href="/login">Sign in</Link></div></div>}
      {me && <div className="grid g2"><Link href="/lost" className="card" style={{ borderColor: 'var(--teal)' }}><div className="lbl">Trace</div><div className="ct" style={{ fontSize: 20 }}>I lost something</div><div className="cs">Voice note or text, your route, the time. The agent keeps searching for you.</div></Link><Link href="/found" className="card"><div className="lbl">Snap &amp; Seal</div><div className="ct" style={{ fontSize: 20 }}>I found something</div><div className="cs">Photo, nearest open REVIA Point, two private details sealed for the owner.</div></Link></div>}
      <div className="grid g21">
        <div className="card" style={{ padding: 12 }}>
          {ref && <LazyMap tileUrl={ref.tileUrl} height={480} lines={ref.rail.map(r => ({ coords: r.coords, color: r.line === 'Al Boraq' ? '#D9A441' : '#94A3A0', weight: r.line === 'Al Boraq' ? 4 : 2.5, opacity: .8 }))}
            points={[...pts.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, color: p.openNow ? '#0F766E' : '#9AA6A4', radius: sel === p.id ? 12 : 9, label: `${p.name} · ${p.openNow ? 'open now' : 'closed'}`, onClick: () => setSel(p.id) })), ...(here ? [{ id: 'me', lat: here.lat, lon: here.lon, color: '#2F6FEB', radius: 7, label: 'You' }] : [])]}
            fit={here ? [[here.lat, here.lon], ...pts.slice(0, 2).map(p => [p.lat, p.lon] as [number, number])] : undefined} />}
          <div className="row tiny mut" style={{ padding: '8px 6px 0' }}><span className="lg"><i style={{ background: '#0F766E' }} />Open REVIA Point</span><span className="lg"><i style={{ background: '#9AA6A4' }} />Closed now</span><span className="lg"><i style={{ background: '#D9A441', borderRadius: 2, height: 4 }} />Al Boraq</span><span className="right">Found items are never shown on any map.</span></div>
        </div>
        <div className="card col">
          <div className="row"><div className="ct">Nearest points</div><button className="btn ghost sm right" onClick={locate}>Use my location</button></div>
          {!origin && <div className="small mut">Use your location or set your home city in Profile to sort by distance.</div>}
          {s && <div className="notice teal"><div><div className="h">{s.name}</div><div>{s.type} · {s.hours} · {s.openNow ? 'Open now' : 'Closed now'}{s.d != null ? ` · ${s.d.toFixed(1)} km` : ''}</div><div className="tiny" style={{ marginTop: 4 }}>Drop-off: bring the item to the desk and quote the item code you get in the app.</div></div></div>}
          <div className="col" style={{ gap: 0 }}>{pts.map(p => <button key={p.id} className="ln" style={{ textAlign: 'left' }} onClick={() => setSel(p.id)}><span className="pin" style={{ background: p.openNow ? 'var(--teal)' : '#9AA6A4', width: 12, height: 12 }} /><div className="grow"><div className="b small">{p.name}</div><div className="tiny mut">{p.hours}{p.venueName ? ` · ${p.venueName}` : ''}</div></div><div className="tiny b">{p.d != null ? `${p.d < 10 ? p.d.toFixed(1) : Math.round(p.d)} km` : ''}</div></button>)}</div>
        </div>
      </div>
    </div>
  );
}
