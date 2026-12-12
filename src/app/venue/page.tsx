'use client';
import { useEffect, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import { api, mad } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';

type Stats = { scope: string; totals: { logged: number; inCustody: number; returned: number; revenueMad: number; medianDaysToReturn: number | null }; perPoint: { id: string; name: string; active: boolean; logged: number; inCustody: number; returned: number; documentsRouted: number; revenueMad: number }[]; heatmap: { lat: number; lon: number; n: number }[]; k: number; hiddenCells: number };
export default function Venue() {
  const { me, toast } = useApp(); const ref = useReference();
  const [s, setS] = useState<Stats | null>(null);
  const [f, setF] = useState({ name: '', type: 'Partner desk', lat: '', lon: '', open: '08:00', close: '20:00', is247: false });
  useEffect(() => { api('/api/venue/stats').then(setS).catch(e => toast('Could not load', e.message, true)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const propose = async () => { try { const r = await api('/api/points', { body: { ...f, lat: +f.lat, lon: +f.lon } }); toast(r.active ? 'Point added' : 'Point proposed', r.active ? undefined : 'An admin will approve it.'); } catch (e) { toast('Could not add', (e as Error).message, true); } };
  if (!s) return <div className="row mut"><span className="spin dk" /> Loading…</div>;
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="grid g4">{[['Items logged', s.totals.logged], ['In custody', s.totals.inCustody], ['Returned', s.totals.returned], ['Revenue share', mad(s.totals.revenueMad)]].map(([l, v]) => <div key={l as string} className="card"><div className="lbl">{l}</div><div className="kpi">{v}</div></div>)}</div>
      <div className="grid g21" style={{ alignItems: 'start' }}>
        <div className="card col" style={{ gap: 8 }}>
          <div className="row"><div className="ct">Where people lose things</div><span className="tiny mut right">anonymized · cells shown only with ≥ {s.k} reports · {s.hiddenCells} cell{s.hiddenCells === 1 ? '' : 's'} hidden</span></div>
          {ref && <LazyMap tileUrl={ref.tileUrl} height={380} heat={s.heatmap} points={ref.points.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, radius: 6, label: p.name }))} />}
          {!s.heatmap.length && <div className="tiny mut">No area has reached {s.k} reports yet.</div>}
        </div>
        <div className="card col" style={{ gap: 8 }}>
          <div className="ct">{s.scope}</div>
          <table className="tbl"><thead><tr><th>Point</th><th>Custody</th><th>Returned</th><th>Share</th></tr></thead><tbody>{s.perPoint.map(p => <tr key={p.id}><td className="b">{p.name}{!p.active && <span className="chip sand" style={{ marginLeft: 6 }}>pending</span>}</td><td>{p.inCustody}</td><td>{p.returned}</td><td>{mad(p.revenueMad)}</td></tr>)}</tbody></table>
          <div className="tiny mut">Median time to return: {s.totals.medianDaysToReturn != null ? `${s.totals.medianDaysToReturn} days` : '—'}. Points keep 15% of the return fee on point handovers.</div>
        </div>
      </div>
      {me && (me.role === 'VENUE' || me.role === 'ADMIN') && <div className="card col" style={{ gap: 10 }}>
        <div className="ct">{me.role === 'ADMIN' ? 'Add a REVIA Point' : 'Propose a new REVIA Point'}</div>
        <div className="grid g3"><div className="field"><label>Name</label><input className="inp" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div><div className="field"><label>Type</label><input className="inp" value={f.type} onChange={e => setF({ ...f, type: e.target.value })} /></div><div className="field"><label>Hours</label><div className="row"><input className="inp" type="time" value={f.open} disabled={f.is247} onChange={e => setF({ ...f, open: e.target.value })} /><input className="inp" type="time" value={f.close} disabled={f.is247} onChange={e => setF({ ...f, close: e.target.value })} /></div></div></div>
        <div className="grid g3"><div className="field"><label>Latitude</label><input className="inp" value={f.lat} onChange={e => setF({ ...f, lat: e.target.value })} /></div><div className="field"><label>Longitude</label><input className="inp" value={f.lon} onChange={e => setF({ ...f, lon: e.target.value })} /></div><label className="switch small" style={{ alignSelf: 'end', paddingBottom: 10 }}><input type="checkbox" checked={f.is247} onChange={e => setF({ ...f, is247: e.target.checked })} />Open 24/7</label></div>
        {ref && <LazyMap tileUrl={ref.tileUrl} height={260} onClick={(lat, lon) => setF(x => ({ ...x, lat: lat.toFixed(5), lon: lon.toFixed(5) }))} points={f.lat ? [{ id: 'new', lat: +f.lat, lon: +f.lon, color: '#D9A441', label: f.name || 'New point' }] : []} />}
        <div className="tiny mut">Tap the map to set the location.</div>
        <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={!f.name || !f.lat} onClick={propose}>{me.role === 'ADMIN' ? 'Add point' : 'Send for approval'}</button>
      </div>}
    </div>
  );
}
