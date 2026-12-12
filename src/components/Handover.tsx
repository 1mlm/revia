'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import LazyMap from './LazyMap';
import CodeVerify from './CodeVerify';
import { api, fmtTime, mad } from './api';
import { useApp } from './Shell';
import { useReference } from './useReference';

type Quote = { tier: string; fee: number; extra: number; tip: number; total: number; pct: { finder: number; revia: number; point: number }; split: { finder: number; point: number; revia: number }; econ: { card: number; ai: number; reserve: number; net: number }; free: boolean; stolen: boolean };
type Opt = { available: boolean; why?: string; quote: Quote; distKm?: number; dest?: { id: string; name: string; hours: string } };
type H = {
  viewer: 'OWNER' | 'FINDER_SIDE'; provider: string;
  item: { code: string; status: string; point: { id: string; name: string; hours: string; lat: number; lon: number }; heldByFinder: boolean; photoUrl: string };
  report: { status: string; isStolen: boolean; ownerHandle: string; finderHandle: string };
  options: Record<string, Opt> | null;
  handover: null | { mode: string; escrowState: string; feeMad: number; extraMad: number; tipMad: number; totalMad: number; split: { finder: number; point: number; revia: number }; destPoint: { name: string; hours: string } | null; proxyName: string | null; safeSpot: { name: string; lat: number; lon: number; kind: string } | null; windowStart: number | null; windowEnd: number | null; deliveredAt: number | null; releasedAt: number | null; releaseReason: string | null; code: string | null; codeExpiresAt: number | null; paymentRef: string | null; autoReleaseAt: number | null };
  events: { from: string; to: string; note: string; at: number }[];
  live: { side: string; lat: number; lon: number; expiresAt: number }[];
};
const MODES: { id: string; t: string; d: string }[] = [
  { id: 'POINT_PICKUP', t: 'Pick up at the point', d: 'Default. Collect it at the desk with your code.' },
  { id: 'TRANSFER', t: 'Transfer to a point near me', d: 'Staff send it to your nearest REVIA Point.' },
  { id: 'SAFE_SPOT', t: 'Meet at a Safe Spot', d: 'The finder still has it: meet at a staffed public place.' },
  { id: 'COURIER', t: 'Courier to my city', d: 'Delivered to you. Escrow releases 48 h after delivery.' },
  { id: 'PROXY', t: 'Someone collects for me', d: 'A named person collects at the point with your code.' }
];
const ESCROW: Record<string, string> = { UNPAID: 'Not paid', ESCROW_HELD: 'Held in escrow', RELEASED_ON_SCAN: 'Released on scan', AUTO_RELEASED_48H: 'Auto-released after 48 h', DISPUTED: 'Disputed (frozen)', REFUNDED: 'Refunded' };

function Breakdown({ q }: { q: Quote }) {
  const w = (x: number) => `${q.fee ? (x / q.fee) * 100 : 0}%`;
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="money small"><span>Return fee ({q.stolen ? 'stolen: waived' : q.free ? 'document: free' : `tier ${q.tier}`})</span><b>{mad(q.fee)}</b>{q.extra > 0 && <><span>Transfer / courier cost (estimate)</span><b>{mad(q.extra)}</b></>}{q.tip > 0 && <><span>Tip (100% to the finder)</span><b>{mad(q.tip)}</b></>}<span className="tot">Total</span><span className="tot">{mad(q.total)}</span></div>
      {q.fee > 0 && <><div className="split"><i style={{ width: w(q.split.finder), background: 'var(--teal)' }} /><i style={{ width: w(q.split.point), background: 'var(--sand)' }} /><i style={{ width: w(q.split.revia), background: 'var(--ink)' }} /></div>
        <div className="row wrap tiny mut" style={{ gap: 12 }}><span className="lg"><i style={{ background: 'var(--teal)' }} />Finder {Math.round(q.pct.finder * 100)}% · {mad(q.split.finder)}</span>{q.split.point > 0 && <span className="lg"><i style={{ background: 'var(--sand)' }} />Point {Math.round(q.pct.point * 100)}% · {mad(q.split.point)}</span>}<span className="lg"><i style={{ background: 'var(--ink)' }} />REVIA {Math.round(q.pct.revia * 100)}% · {mad(q.split.revia)}</span></div>
        <div className="tiny mut">REVIA unit economics on this return: card fee {mad(q.econ.card)} (2%) · AI cost ≈ {mad(q.econ.ai)} · dispute reserve {mad(q.econ.reserve)} (5%) · net {mad(q.econ.net)}</div></>}
    </div>
  );
}

export default function Handover({ reportId, onChange }: { reportId: string; onChange?: () => void }) {
  const { toast } = useApp(); const ref = useReference();
  const [d, setD] = useState<H | null>(null), [err, setErr] = useState('');
  const [mode, setMode] = useState('POINT_PICKUP'), [tip, setTip] = useState(0), [proxy, setProxy] = useState(''), [busy, setBusy] = useState(false);
  const [qr, setQr] = useState(''), [spots, setSpots] = useState<{ name: string; lat: number; lon: number; kind: string; km: number; source: string }[] | null>(null);
  const [sharing, setSharing] = useState(false), [now, setNow] = useState(Date.now()), [dispute, setDispute] = useState('');
  const watch = useRef<number | null>(null);
  const load = async () => { try { const r = await api<H>(`/api/reports/${reportId}/handover`); setD(r); setErr(''); } catch (e) { setErr((e as Error).message); } };
  useEffect(() => { load(); const t = setInterval(load, 5000); const c = setInterval(() => setNow(Date.now()), 1000); return () => { clearInterval(t); clearInterval(c); if (watch.current != null) navigator.geolocation.clearWatch(watch.current); }; }, [reportId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d?.handover?.code) QRCode.toDataURL(`REVIA:${d.handover.code}`, { margin: 1, width: 300, color: { dark: '#0B1F1E', light: '#FFFFFF' } }).then(setQr); else setQr(''); }, [d?.handover?.code]);
  useEffect(() => { if (d?.handover?.mode) setMode(d.handover.mode); }, [d?.handover?.mode]);
  const act = async (body: Record<string, unknown>, ok?: string) => {
    setBusy(true);
    try { await api(`/api/reports/${reportId}/handover`, { body }); if (ok) toast(ok); await load(); onChange?.(); }
    catch (e) { toast('Could not do that', (e as Error).message, true); } finally { setBusy(false); }
  };
  const loadSpots = () => navigator.geolocation?.getCurrentPosition(
    p => api(`/api/reports/${reportId}/safe-spots?lat=${p.coords.latitude}&lon=${p.coords.longitude}`).then(r => setSpots(r.spots)),
    () => api(`/api/reports/${reportId}/safe-spots`).then(r => setSpots(r.spots)), { timeout: 6000 });
  const share = () => {
    if (sharing) { if (watch.current != null) navigator.geolocation.clearWatch(watch.current); watch.current = null; setSharing(false); api(`/api/reports/${reportId}/handover`, { body: { action: 'stop-location' } }); return; }
    watch.current = navigator.geolocation.watchPosition(p => api(`/api/reports/${reportId}/handover`, { body: { action: 'location', lat: p.coords.latitude, lon: p.coords.longitude } }).catch(() => {}), () => toast('Location unavailable', undefined, true), { enableHighAccuracy: true });
    setSharing(true);
  };
  if (err && !d) return <div className="notice red small">{err}</div>;
  if (!d) return null;
  const h = d.handover, owner = d.viewer === 'OWNER';
  const done = h && ['RELEASED_ON_SCAN', 'AUTO_RELEASED_48H'].includes(h.escrowState);
  const windowLeft = h?.windowEnd ? Math.max(0, h.windowEnd - now) : 0;

  return (
    <div className="card col" style={{ gap: 14 }}>
      <div className="row"><div className="ct">Handover</div>{h && <span className={`chip right ${h.escrowState === 'DISPUTED' ? 'red' : h.escrowState === 'UNPAID' ? 'ghost' : ''}`}>{ESCROW[h.escrowState]}</span>}</div>
      <div className="row small"><img src={d.item.photoUrl} alt="" style={{ width: 72, height: 72, objectFit: 'contain', borderRadius: 10, background: '#F7FAF9' }} /><div><div className="b">{d.item.code}</div><div className="mut">{d.item.status === 'RETURNED' ? `Returned to ${d.report.ownerHandle}` : d.item.heldByFinder ? `Still with the finder (drop-off planned at ${d.item.point.name})` : `${d.item.status === 'IN_TRANSIT' ? 'In transit from' : 'In custody at'} ${d.item.point.name} · ${d.item.point.hours}`}</div></div></div>
      {d.report.isStolen && <div className="notice red small">Stolen item: no fee, no finder reward. Bring your police report to the handover.</div>}

      {done && <div className="notice teal"><div><div className="h">Returned {h!.releasedAt ? fmtTime(h!.releasedAt) : ''}</div>{h!.releaseReason}. Karma updated. The chat is closed.</div></div>}

      {/* choose + pay */}
      {owner && d.options && !done && <>
        <div className="seg">{MODES.map(m => { const o = d.options![m.id]; return (
          <button key={m.id} className={`opt ${mode === m.id ? 'on' : ''}`} disabled={!o.available} style={{ opacity: o.available ? 1 : .5 }} onClick={() => setMode(m.id)}>
            <div className="row"><div className="t">{m.t}</div><div className="right b small">{mad(o.quote.total)}</div></div>
            <div className="d">{o.available ? m.d : o.why}{o.dest ? ` → ${o.dest.name}` : ''}{o.distKm ? ` · ≈ ${o.distKm} km` : ''}</div>
          </button>); })}</div>
        {mode === 'PROXY' && <div className="field"><label>Full name of the person collecting (staff will check their ID)</label><input className="inp" value={proxy} onChange={e => setProxy(e.target.value)} /></div>}
        {!d.options[mode].quote.free && <div className="field"><label>Optional tip for the finder: <b>{tip} MAD</b> (100% goes to them)</label><input type="range" min={0} max={200} step={10} value={tip} onChange={e => setTip(+e.target.value)} /></div>}
        <Breakdown q={{ ...d.options[mode].quote, tip: d.options[mode].quote.free ? 0 : tip, total: d.options[mode].quote.fee + d.options[mode].quote.extra + (d.options[mode].quote.free ? 0 : tip) }} />
        <div className="row">
          <button className="btn ghost" disabled={busy} onClick={() => act({ action: 'choose', mode, tipMad: tip, proxyName: proxy || undefined, destPointId: d.options![mode].dest?.id }, 'Handover saved')}>Save choice</button>
          {h?.escrowState === 'UNPAID' && h.mode === mode && d.item.heldByFinder && mode !== 'SAFE_SPOT' && <div className="small mut">You can pay once the finder drops the item at {d.item.point.name}. We'll keep your choice.</div>}
          {h?.escrowState === 'UNPAID' && h.mode === mode && !(d.item.heldByFinder && mode !== 'SAFE_SPOT') && <button className="btn" disabled={busy} onClick={() => act({ action: 'pay' }, h.totalMad > 0 ? 'Payment held in escrow' : 'Handover confirmed')}>{h.totalMad > 0 ? `Pay ${mad(h.totalMad)} into escrow` : 'Confirm (free)'}</button>}
        </div>
        <div className="tiny mut">Payments: {d.provider}. Funds are released only when a person scans your code.</div>
      </>}
      {!owner && h?.escrowState === 'UNPAID' && <div className="notice sand small">The owner is choosing how to collect the item.</div>}
      {!owner && !h && <div className="notice sand small">Ownership is verified. The owner will choose a handover option.</div>}

      {/* active handover */}
      {h && ['ESCROW_HELD', 'DISPUTED'].includes(h.escrowState) && <>
        <div className="kv small"><div className="k">Mode</div><div className="v">{MODES.find(m => m.id === h.mode)?.t}{h.proxyName ? ` · ${h.proxyName}` : ''}</div>{h.destPoint && <><div className="k">Destination</div><div className="v">{h.destPoint.name} · {h.destPoint.hours}</div></>}<div className="k">In escrow</div><div className="v">{mad(h.totalMad)}{h.paymentRef ? ` · ref ${h.paymentRef}` : ''}</div></div>
        {owner && h.code && <div className="row wrap" style={{ gap: 16, alignItems: 'center' }}>
          {qr && <img src={qr} alt="Handover QR code" className="qrw" />}
          <div className="col" style={{ gap: 4 }}><div className="lbl">Your one-time code</div><div className="code">{h.code.slice(0, 3)} {h.code.slice(3)}</div><div className="tiny mut">Show it only when you are holding your item. Valid until {fmtTime(h.codeExpiresAt!)}.</div><button className="tiny b" style={{ color: 'var(--teal)', textAlign: 'left' }} onClick={() => act({ action: 'regenerate-code' }, 'New code issued')}>Issue a new code</button></div>
        </div>}
        {h.mode === 'POINT_PICKUP' && <div className="notice teal small">{owner ? `Go to ${d.item.point.name} (${d.item.point.hours}). Staff scan your code and check the item against its photo.` : 'Staff at the point release the item when they scan the owner’s code.'}</div>}
        {h.mode === 'PROXY' && <div className="notice teal small">{owner ? `Send the code to ${h.proxyName}. They show it with their ID at ${d.item.point.name}.` : `${h.proxyName} will collect with the owner’s code and ID.`}</div>}
        {h.mode === 'TRANSFER' && <div className="notice teal small">{d.item.status === 'IN_TRANSIT' ? `On its way to ${h.destPoint?.name}.` : d.item.status === 'CUSTODY' && h.destPoint && d.item.point.name === h.destPoint.name ? `Arrived at ${h.destPoint.name}. Collect it with your code.` : 'Waiting for staff to send it.'}</div>}
        {h.mode === 'COURIER' && <div className="col" style={{ gap: 8 }}>
          <div className="notice teal small">{h.deliveredAt ? `Delivered ${fmtTime(h.deliveredAt)}. Escrow releases automatically ${fmtTime(h.autoReleaseAt!)} unless you report a problem.` : d.item.status === 'IN_TRANSIT' ? 'With the courier.' : 'Waiting for the point to hand it to the courier.'}</div>
          {!owner && !h.deliveredAt && <div className="row">{d.item.status !== 'IN_TRANSIT' && <button className="btn ghost sm" onClick={() => act({ action: 'courier-dispatched' }, 'Marked as handed to the courier')}>Handed to courier</button>}<button className="btn sm" onClick={() => act({ action: 'delivered' }, 'Marked delivered')}>Mark delivered</button></div>}
          {owner && h.deliveredAt && h.escrowState === 'ESCROW_HELD' && <button className="btn" onClick={() => act({ action: 'confirm-received' }, 'Thanks! Escrow released.')}>I received it</button>}
        </div>}
        {h.mode === 'SAFE_SPOT' && <div className="col" style={{ gap: 10 }}>
          <div className="row"><div className="b">Safe Spot</div><button className="btn ghost sm right" onClick={loadSpots}>Suggest places</button></div>
          {h.safeSpot && <div className="notice teal small"><div><div className="h">{h.safeSpot.name}</div>{h.safeSpot.kind}</div></div>}
          {spots && <div className="col" style={{ gap: 0 }}>{spots.map(s => <button key={s.name + s.lat} className="ln" style={{ textAlign: 'left' }} onClick={() => act({ action: 'safe-spot', name: s.name, lat: s.lat, lon: s.lon, kind: s.kind }, 'Safe Spot proposed')}><span className="chip ghost">{s.kind}</span><span className="grow small b">{s.name}</span><span className="tiny mut">{s.km} km from midpoint{s.source === 'osm' ? ' · OSM' : ''}</span></button>)}</div>}
          {ref && (h.safeSpot || d.live.length > 0) && <LazyMap tileUrl={ref.tileUrl} height={240} points={[...(h.safeSpot ? [{ id: 'spot', lat: h.safeSpot.lat, lon: h.safeSpot.lon, color: '#0F766E', radius: 11, label: h.safeSpot.name }] : []), ...d.live.map(l => ({ id: l.side, lat: l.lat, lon: l.lon, color: '#2F6FEB', radius: 8, label: l.side === 'OWNER' ? d.report.ownerHandle : d.report.finderHandle }))]} fit={[...(h.safeSpot ? [[h.safeSpot.lat, h.safeSpot.lon] as [number, number]] : []), ...d.live.map(l => [l.lat, l.lon] as [number, number])]} />}
          {windowLeft > 0 ? <div className="row"><span className="chip sand">Window: {Math.floor(windowLeft / 60000)}:{String(Math.floor(windowLeft / 1000) % 60).padStart(2, '0')} left</span><button className={`btn sm ${sharing ? 'red' : ''}`} onClick={share}>{sharing ? 'Stop sharing location' : 'Share live location'}</button></div>
            : h.safeSpot && <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => act({ action: 'start-window' }, '30-minute window started')}>I’m on my way: start the 30-minute window</button>}
          {!owner && <div className="col" style={{ gap: 6 }}><div className="b small">When you hand it over, type or scan the owner’s code</div><CodeVerify onDone={() => { load(); onChange?.(); }} /></div>}
        </div>}
        {owner && h.escrowState === 'ESCROW_HELD' && <details className="small"><summary className="b" style={{ cursor: 'pointer', color: 'var(--red)' }}>Report a problem</summary><div className="row" style={{ marginTop: 8 }}><input className="inp" value={dispute} onChange={e => setDispute(e.target.value)} placeholder="What went wrong?" /><button className="btn red sm" disabled={dispute.length < 5} onClick={() => act({ action: 'dispute', reason: dispute }, 'Escrow frozen for review')}>Freeze escrow</button></div></details>}
        {h.escrowState === 'DISPUTED' && <div className="notice red small">Escrow is frozen while an admin reviews the problem.</div>}
      </>}

      {d.events.length > 0 && <div className="timeline">{d.events.map((e, i) => <div key={i}><i /><span className="b">{ESCROW[e.to]}</span><span className="mut">{e.note} · {fmtTime(e.at)}</span></div>)}</div>}
    </div>
  );
}
