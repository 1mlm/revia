'use client';
import { useEffect, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import { api, mad } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';
import { Check, CONTROL_CLASS, Field, Loading, Panel, Pill } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

type Stats = { scope: string; totals: { logged: number; inCustody: number; returned: number; revenueMad: number; medianDaysToReturn: number | null }; perPoint: { id: string; name: string; active: boolean; logged: number; inCustody: number; returned: number; documentsRouted: number; revenueMad: number }[]; heatmap: { lat: number; lon: number; n: number }[]; k: number; hiddenCells: number };
export default function Venue() {
  const { me, toast } = useApp(); const ref = useReference();
  const [s, setS] = useState<Stats | null>(null);
  const [f, setF] = useState({ name: '', type: 'Partner desk', lat: '', lon: '', open: '08:00', close: '20:00', is247: false });
  useEffect(() => { api('/api/venue/stats').then(setS).catch(e => toast('Could not load', e.message, true)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const propose = async () => { try { const r = await api('/api/points', { body: { ...f, lat: +f.lat, lon: +f.lon } }); toast(r.active ? 'Point added' : 'Point proposed', r.active ? undefined : 'An admin will approve it.'); } catch (e) { toast('Could not add', (e as Error).message, true); } };
  if (!s) return <Loading />;
  const totals = [['Items logged', s.totals.logged], ['In custody', s.totals.inCustody], ['Returned', s.totals.returned], ['Revenue share', mad(s.totals.revenueMad)]];
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{totals.map(([label, value]) => <Panel key={label}><div className="text-sm text-muted-foreground">{label}</div><div className="text-3xl font-bold">{value}</div></Panel>)}</div>
      <div className="grid items-start gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Panel title="Where people lose things" emoji="map">
          <p className="text-xs text-muted-foreground">anonymized · cells shown only with ≥ {s.k} reports · {s.hiddenCells} cell{s.hiddenCells === 1 ? '' : 's'} hidden</p>
          {ref && <LazyMap tileUrl={ref.tileUrl} height={380} heat={s.heatmap} points={ref.points.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, radius: 6, label: p.name }))} />}
          {!s.heatmap.length && <p className="text-xs text-muted-foreground">No area has reached {s.k} reports yet.</p>}
        </Panel>
        <Panel title={s.scope} emoji="chart">
          <ul className="flex flex-col divide-y">{s.perPoint.map(p => <li key={p.id} className="py-2 text-sm"><div className="flex items-center gap-2 font-semibold">{p.name}{!p.active && <Pill tone="sun">pending</Pill>}</div><div className="text-muted-foreground">{p.inCustody} in custody · {p.returned} returned · {mad(p.revenueMad)}</div></li>)}</ul>
          <p className="text-xs text-muted-foreground">Median time to return: {s.totals.medianDaysToReturn != null ? `${s.totals.medianDaysToReturn} days` : '—'}. Points keep 15% of the return fee on point handovers.</p>
        </Panel>
      </div>
      {me && (me.role === 'VENUE' || me.role === 'ADMIN') && <Panel title={me.role === 'ADMIN' ? 'Add a REVIA Point' : 'Propose a new REVIA Point'} emoji="pin">
        <div className="grid gap-3 md:grid-cols-3"><Field label="Name"><input className={CONTROL_CLASS} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field><Field label="Type"><input className={CONTROL_CLASS} value={f.type} onChange={e => setF({ ...f, type: e.target.value })} /></Field><Field label="Hours"><span className="flex gap-2"><input className={CONTROL_CLASS} type="time" value={f.open} disabled={f.is247} onChange={e => setF({ ...f, open: e.target.value })} /><input className={CONTROL_CLASS} type="time" value={f.close} disabled={f.is247} onChange={e => setF({ ...f, close: e.target.value })} /></span></Field></div>
        <div className="grid gap-3 md:grid-cols-3"><Field label="Latitude"><input className={CONTROL_CLASS} value={f.lat} onChange={e => setF({ ...f, lat: e.target.value })} /></Field><Field label="Longitude"><input className={CONTROL_CLASS} value={f.lon} onChange={e => setF({ ...f, lon: e.target.value })} /></Field><Check checked={f.is247} onChange={e => setF({ ...f, is247: e.target.checked })}>Open 24/7</Check></div>
        {ref && <LazyMap tileUrl={ref.tileUrl} height={260} onClick={(lat, lon) => setF(x => ({ ...x, lat: lat.toFixed(5), lon: lon.toFixed(5) }))} points={f.lat ? [{ id: 'new', lat: +f.lat, lon: +f.lon, color: '#F59E0B', label: f.name || 'New point' }] : []} />}
        <p className="text-xs text-muted-foreground">Tap the map to set the location.</p>
        <Button className="h-10 self-start" disabled={!f.name || !f.lat} onClick={propose}>{me.role === 'ADMIN' ? 'Add point' : 'Send for approval'}</Button>
      </Panel>}
    </>
  );
}
