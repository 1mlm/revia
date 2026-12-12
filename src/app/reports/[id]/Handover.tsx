'use client';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import LazyMap from '@/components/LazyMap';
import CodeVerify from '@/components/CodeVerify';
import { api, fmtTime, mad } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';
import { Choice, CONTROL_CLASS, Facts, Field, Notice, Panel, Pill } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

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
  const toWidth = (amount: number) => `${q.fee ? (amount / q.fee) * 100 : 0}%`;
  const rows: [string, number][] = [[`Return fee (${q.stolen ? 'stolen: waived' : q.free ? 'document: free' : `tier ${q.tier}`})`, q.fee]];
  if (q.extra > 0) rows.push(['Transfer / courier cost (estimate)', q.extra]);
  if (q.tip > 0) rows.push(['Tip (100% to the finder)', q.tip]);
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl bg-secondary p-3 text-sm">
      {rows.map(([name, amount]) => <div key={name} className="flex justify-between gap-3"><span>{name}</span><b>{mad(amount)}</b></div>)}
      <div className="flex justify-between border-t pt-2 text-lg font-bold"><span>Total</span><span>{mad(q.total)}</span></div>
      {q.fee > 0 && <><div className="flex h-3 overflow-hidden rounded-full"><i className="bg-primary" style={{ width: toWidth(q.split.finder) }} /><i className="bg-amber-400" style={{ width: toWidth(q.split.point) }} /><i className="bg-violet-500" style={{ width: toWidth(q.split.revia) }} /></div>
        <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground"><span>Finder {Math.round(q.pct.finder * 100)}% · {mad(q.split.finder)}</span>{q.split.point > 0 && <span>Point {Math.round(q.pct.point * 100)}% · {mad(q.split.point)}</span>}<span>REVIA {Math.round(q.pct.revia * 100)}% · {mad(q.split.revia)}</span></div>
        <div className="text-xs text-muted-foreground">REVIA unit economics on this return: card fee {mad(q.econ.card)} (2%) · AI cost ≈ {mad(q.econ.ai)} · dispute reserve {mad(q.econ.reserve)} (5%) · net {mad(q.econ.net)}</div></>}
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
  if (err && !d) return <Notice tone="red">{err}</Notice>;
  if (!d) return null;
  const h = d.handover, owner = d.viewer === 'OWNER';
  const done = h && ['RELEASED_ON_SCAN', 'AUTO_RELEASED_48H'].includes(h.escrowState);
  const windowLeft = h?.windowEnd ? Math.max(0, h.windowEnd - now) : 0;
  const itemLocation = d.item.status === 'RETURNED' ? `Returned to ${d.report.ownerHandle}` : d.item.heldByFinder ? `Still with the finder (drop-off planned at ${d.item.point.name})` : `${d.item.status === 'IN_TRANSIT' ? 'In transit from' : 'In custody at'} ${d.item.point.name} · ${d.item.point.hours}`;
  const isWaitingForDropOff = d.item.heldByFinder && mode !== 'SAFE_SPOT';
  const option = d.options?.[mode];
  const chosenTip = option?.quote.free ? 0 : tip;

  return (
    <Panel title="Handover" emoji="handshake" action={h && <Pill tone={h.escrowState === 'DISPUTED' ? 'red' : h.escrowState === 'UNPAID' ? 'gray' : 'teal'}>{ESCROW[h.escrowState]}</Pill>}>
      <div className="flex items-center gap-3 text-sm"><img src={d.item.photoUrl} alt="" className="size-18 rounded-2xl bg-muted object-contain" /><div><div className="font-semibold">{d.item.code}</div><div className="text-muted-foreground">{itemLocation}</div></div></div>
      {d.report.isStolen && <Notice tone="red">Stolen item: no fee, no finder reward. Bring your police report to the handover.</Notice>}
      {done && <Notice emoji="party" title={`Returned ${h!.releasedAt ? fmtTime(h!.releasedAt) : ''}`}>{h!.releaseReason}. Karma updated. The chat is closed.</Notice>}

      {owner && option && !done && <>
        {MODES.map(m => { const o = d.options![m.id]; return <Choice key={m.id} selected={mode === m.id} disabled={!o.available} title={m.t} detail={<>{o.available ? m.d : o.why}{o.dest ? ` → ${o.dest.name}` : ''}{o.distKm ? ` · ≈ ${o.distKm} km` : ''}</>} right={<span className="text-sm font-semibold">{mad(o.quote.total)}</span>} onClick={() => setMode(m.id)} />; })}
        {mode === 'PROXY' && <Field label="Full name of the person collecting (staff will check their ID)"><input className={CONTROL_CLASS} value={proxy} onChange={e => setProxy(e.target.value)} /></Field>}
        {!option.quote.free && <Field label={<>Optional tip for the finder: <b className="text-foreground">{tip} MAD</b> (100% goes to them)</>}><input type="range" min={0} max={200} step={10} value={tip} onChange={e => setTip(+e.target.value)} /></Field>}
        <Breakdown q={{ ...option.quote, tip: chosenTip, total: option.quote.fee + option.quote.extra + chosenTip }} />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={busy} onClick={() => act({ action: 'choose', mode, tipMad: tip, proxyName: proxy || undefined, destPointId: option.dest?.id }, 'Handover saved')}>Save choice</Button>
          {h?.escrowState === 'UNPAID' && h.mode === mode && isWaitingForDropOff && <p className="text-sm text-muted-foreground">You can pay once the finder drops the item at {d.item.point.name}. We&apos;ll keep your choice.</p>}
          {h?.escrowState === 'UNPAID' && h.mode === mode && !isWaitingForDropOff && <Button disabled={busy} onClick={() => act({ action: 'pay' }, h.totalMad > 0 ? 'Payment held in escrow' : 'Handover confirmed')}>{h.totalMad > 0 ? `Pay ${mad(h.totalMad)} into escrow` : 'Confirm (free)'}</Button>}
        </div>
        <p className="text-xs text-muted-foreground">Payments: {d.provider}. Funds are released only when a person scans your code.</p>
      </>}
      {!owner && h?.escrowState === 'UNPAID' && <Notice tone="sun">The owner is choosing how to collect the item.</Notice>}
      {!owner && !h && <Notice tone="sun">Ownership is verified. The owner will choose a handover option.</Notice>}

      {h && ['ESCROW_HELD', 'DISPUTED'].includes(h.escrowState) && <>
        <Facts rows={[['Mode', `${MODES.find(m => m.id === h.mode)?.t}${h.proxyName ? ` · ${h.proxyName}` : ''}`], ...(h.destPoint ? [['Destination', `${h.destPoint.name} · ${h.destPoint.hours}`] as [string, string]] : []), ['In escrow', `${mad(h.totalMad)}${h.paymentRef ? ` · ref ${h.paymentRef}` : ''}`]]} />
        {owner && h.code && <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-primary/10 p-4">
          {qr && <img src={qr} alt="Handover QR code" className="size-36 rounded-2xl bg-white p-2" />}
          <div><div className="text-sm text-muted-foreground">Your one-time code</div><div className="font-mono text-4xl font-bold tracking-wider">{h.code.slice(0, 3)} {h.code.slice(3)}</div><div className="text-xs text-muted-foreground">Show it only when you are holding your item. Valid until {fmtTime(h.codeExpiresAt!)}.</div><Button variant="link" className="h-auto p-0" onClick={() => act({ action: 'regenerate-code' }, 'New code issued')}>Issue a new code</Button></div>
        </div>}
        {h.mode === 'POINT_PICKUP' && <Notice>{owner ? `Go to ${d.item.point.name} (${d.item.point.hours}). Staff scan your code and check the item against its photo.` : 'Staff at the point release the item when they scan the owner’s code.'}</Notice>}
        {h.mode === 'PROXY' && <Notice>{owner ? `Send the code to ${h.proxyName}. They show it with their ID at ${d.item.point.name}.` : `${h.proxyName} will collect with the owner’s code and ID.`}</Notice>}
        {h.mode === 'TRANSFER' && <Notice>{d.item.status === 'IN_TRANSIT' ? `On its way to ${h.destPoint?.name}.` : d.item.status === 'CUSTODY' && h.destPoint && d.item.point.name === h.destPoint.name ? `Arrived at ${h.destPoint.name}. Collect it with your code.` : 'Waiting for staff to send it.'}</Notice>}
        {h.mode === 'COURIER' && <>
          <Notice>{h.deliveredAt ? `Delivered ${fmtTime(h.deliveredAt)}. Escrow releases automatically ${fmtTime(h.autoReleaseAt!)} unless you report a problem.` : d.item.status === 'IN_TRANSIT' ? 'With the courier.' : 'Waiting for the point to hand it to the courier.'}</Notice>
          {!owner && !h.deliveredAt && <div className="flex gap-2">{d.item.status !== 'IN_TRANSIT' && <Button variant="outline" size="sm" onClick={() => act({ action: 'courier-dispatched' }, 'Marked as handed to the courier')}>Handed to courier</Button>}<Button size="sm" onClick={() => act({ action: 'delivered' }, 'Marked delivered')}>Mark delivered</Button></div>}
          {owner && h.deliveredAt && h.escrowState === 'ESCROW_HELD' && <Button onClick={() => act({ action: 'confirm-received' }, 'Thanks! Escrow released.')}>I received it</Button>}
        </>}
        {h.mode === 'SAFE_SPOT' && <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between"><span className="font-semibold">Safe Spot</span><Button variant="outline" size="sm" onClick={loadSpots}>Suggest places</Button></div>
          {h.safeSpot && <Notice emoji="pin" title={h.safeSpot.name}>{h.safeSpot.kind}</Notice>}
          {spots?.map(s => <button key={s.name + s.lat} className="flex items-center gap-2 rounded-xl border p-2 text-left text-sm hover:bg-muted" onClick={() => act({ action: 'safe-spot', name: s.name, lat: s.lat, lon: s.lon, kind: s.kind }, 'Safe Spot proposed')}><Pill tone="gray">{s.kind}</Pill><span className="min-w-0 flex-1 font-semibold">{s.name}</span><span className="text-xs text-muted-foreground">{s.km} km from midpoint{s.source === 'osm' ? ' · OSM' : ''}</span></button>)}
          {ref && (h.safeSpot || d.live.length > 0) && <LazyMap tileUrl={ref.tileUrl} height={240} points={[...(h.safeSpot ? [{ id: 'spot', lat: h.safeSpot.lat, lon: h.safeSpot.lon, color: '#0F766E', radius: 11, label: h.safeSpot.name }] : []), ...d.live.map(l => ({ id: l.side, lat: l.lat, lon: l.lon, color: '#2F6FEB', radius: 8, label: l.side === 'OWNER' ? d.report.ownerHandle : d.report.finderHandle }))]} fit={[...(h.safeSpot ? [[h.safeSpot.lat, h.safeSpot.lon] as [number, number]] : []), ...d.live.map(l => [l.lat, l.lon] as [number, number])]} />}
          {windowLeft > 0 ? <div className="flex flex-wrap items-center gap-2"><Pill tone="sun">Window: {Math.floor(windowLeft / 60000)}:{String(Math.floor(windowLeft / 1000) % 60).padStart(2, '0')} left</Pill><Button size="sm" variant={sharing ? 'destructive' : 'default'} onClick={share}>{sharing ? 'Stop sharing location' : 'Share live location'}</Button></div>
            : h.safeSpot && <Button size="sm" className="self-start" onClick={() => act({ action: 'start-window' }, '30-minute window started')}>I’m on my way: start the 30-minute window</Button>}
          {!owner && <><div className="text-sm font-semibold">When you hand it over, type or scan the owner’s code</div><CodeVerify onDone={() => { load(); onChange?.(); }} /></>}
        </div>}
        {owner && h.escrowState === 'ESCROW_HELD' && <details className="text-sm"><summary className="font-semibold text-destructive">Report a problem</summary><div className="mt-2 flex gap-2"><input className={CONTROL_CLASS} value={dispute} onChange={e => setDispute(e.target.value)} placeholder="What went wrong?" /><Button variant="destructive" className="h-10" disabled={dispute.length < 5} onClick={() => act({ action: 'dispute', reason: dispute }, 'Escrow frozen for review')}>Freeze escrow</Button></div></details>}
        {h.escrowState === 'DISPUTED' && <Notice tone="red">Escrow is frozen while an admin reviews the problem.</Notice>}
      </>}

      {d.events.length > 0 && <ol className="flex flex-col gap-2 text-sm">{d.events.map((e, i) => <li key={i} className="flex gap-2"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" /><span><b>{ESCROW[e.to]}</b> <span className="text-muted-foreground">{e.note} · {fmtTime(e.at)}</span></span></li>)}</ol>}
    </Panel>
  );
}
