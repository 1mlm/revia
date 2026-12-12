'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import CodeVerify from '@/components/CodeVerify';
import { api, fmtTime, mad, STATUS_LABEL, statusChip } from '@/components/api';
import { useApp } from '@/components/Shell';

type Item = { id: string; code: string; status: string; point: string; category: string; colour: string | null; brand: string | null; description: string; visibleMarks: string[]; isDocument: boolean; feeMad: number; foundAt: number; reserved: boolean; aiModel: string | null; finder: string; sealed: string[]; photoUrl: string };
type Hand = { reportId: string; itemCode: string; itemStatus: string; mode: string; escrowState: string; totalMad: number; proxyName: string | null; from: string; to: string | null; deliveredAt: number | null; incoming: boolean; outgoing: boolean };

/** Point desk: release with code / QR, check in drop-offs, custody list with sealed details, transfers & courier. */
export default function Desk() {
  const { me, toast } = useApp();
  const [d, setD] = useState<{ points: { name: string; hours: string }[]; items: Item[]; handovers: Hand[] } | null>(null);
  const [edit, setEdit] = useState<Record<string, string[]>>({}), [filter, setFilter] = useState('open');
  const load = () => api('/api/staff/desk').then(setD).catch(e => toast('Could not load', e.message, true));
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const post = async (path: string, body: unknown, ok: string) => { try { await api(path, { body }); toast(ok); load(); } catch (e) { toast('Could not do that', (e as Error).message, true); } };
  const saveSealed = async (id: string) => { try { await api(`/api/items/${id}/sealed`, { method: 'PUT', body: { details: edit[id] } }); toast('Sealed details updated'); setEdit(e => { const n = { ...e }; delete n[id]; return n; }); load(); } catch (e) { toast('Could not save', (e as Error).message, true); } };
  if (!me || !d) return <div className="row mut"><span className="spin dk" /> Loading…</div>;
  const items = d.items.filter(i => filter === 'all' ? true : filter === 'awaiting' ? i.status === 'AWAITING_DROPOFF' : !['RETURNED'].includes(i.status));
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card col" style={{ gap: 10 }}><div className="ct">Release an item</div><div className="small mut">Ask the owner (or their proxy) for the 6-digit code or scan their QR. Check the item against its photo, then release.</div><CodeVerify onDone={load} /></div>
        <div className="card col" style={{ gap: 8 }}>
          <div className="ct">{me.role === 'ADMIN' ? 'All points' : d.points[0]?.name}</div>{me.role !== 'ADMIN' && <div className="small mut">{d.points[0]?.hours}</div>}
          <div className="row" style={{ gap: 20 }}><div><div className="kpi">{d.items.filter(i => i.status === 'CUSTODY').length}</div><div className="tiny mut">in custody</div></div><div><div className="kpi">{d.items.filter(i => i.status === 'AWAITING_DROPOFF').length}</div><div className="tiny mut">awaiting drop-off</div></div><div><div className="kpi">{d.handovers.length}</div><div className="tiny mut">active handovers</div></div></div>
          <Link href="/found" className="btn sm" style={{ alignSelf: 'flex-start' }}>Log an item handed in here</Link>
        </div>
      </div>
      {d.handovers.length > 0 && <div className="card"><div className="ct" style={{ marginBottom: 8 }}>Active handovers</div><table className="tbl"><thead><tr><th>Item</th><th>Mode</th><th>Escrow</th><th>Status</th><th></th></tr></thead><tbody>{d.handovers.map(h => <tr key={h.reportId}><td className="b">{h.itemCode}</td><td>{h.mode.replace('_', ' ').toLowerCase()}{h.proxyName ? ` · ${h.proxyName}` : ''}{h.to ? ` → ${h.to}` : ''}</td><td>{mad(h.totalMad)} · {h.escrowState === 'DISPUTED' ? <span className="chip red">disputed</span> : 'held'}</td><td>{STATUS_LABEL[h.itemStatus]}{h.deliveredAt ? ' · delivered' : ''}</td><td style={{ textAlign: 'right' }}>
        {h.outgoing && h.mode === 'TRANSFER' && <button className="btn sm" onClick={() => post(`/api/reports/${h.reportId}/handover`, { action: 'transfer-sent' }, 'Marked as sent')}>Mark sent</button>}
        {h.incoming && <button className="btn sm" onClick={() => post(`/api/reports/${h.reportId}/handover`, { action: 'transfer-received' }, 'Checked in')}>Received</button>}
        {h.mode === 'COURIER' && h.itemStatus === 'CUSTODY' && <button className="btn sm" onClick={() => post(`/api/reports/${h.reportId}/handover`, { action: 'courier-dispatched' }, 'Handed to courier')}>Handed to courier</button>}
        {h.mode === 'COURIER' && h.itemStatus === 'IN_TRANSIT' && !h.deliveredAt && <button className="btn sm" onClick={() => post(`/api/reports/${h.reportId}/handover`, { action: 'delivered' }, 'Marked delivered')}>Delivered</button>}
        <Link className="btn ghost sm" style={{ marginLeft: 6 }} href={`/reports/${h.reportId}`}>Open</Link></td></tr>)}</tbody></table></div>}
      <div className="card col" style={{ gap: 10 }}>
        <div className="row"><div className="ct">Items</div><div className="row right" style={{ gap: 6 }}>{[['open', 'Open'], ['awaiting', 'Awaiting drop-off'], ['all', 'All']].map(([k, l]) => <button key={k} className={`chip ${filter === k ? 'dark' : 'ghost'}`} onClick={() => setFilter(k)}>{l}</button>)}</div></div>
        {!items.length && <div className="empty">No items here yet.</div>}
        <div className="grid g2">{items.map(i => <div key={i.id} className="card col" style={{ gap: 8, padding: 14 }}>
          <div className="row"><span className="b">{i.code}</span>{me.role === 'ADMIN' && <span className="tiny mut">{i.point}</span>}<span className={`${statusChip(i.status)} right`}>{i.reserved && i.status !== 'RETURNED' ? 'Owner verified' : STATUS_LABEL[i.status]}</span></div>
          <div className="row" style={{ alignItems: 'flex-start' }}><img src={i.photoUrl} alt="" style={{ width: 110, height: 110, objectFit: 'contain', background: '#F7FAF9', borderRadius: 10 }} /><div className="small grow"><div className="b">{[i.category, i.colour, i.brand].filter(Boolean).join(' · ')}</div><div className="mut">{i.description}</div><div className="tiny mut" style={{ marginTop: 4 }}>Found {fmtTime(i.foundAt)} by {i.finder} · {i.isDocument ? 'document' : mad(i.feeMad)} · {i.aiModel}</div></div></div>
          {!i.isDocument && (edit[i.id] ? <div className="col" style={{ gap: 6 }}>{edit[i.id].map((s, k) => <input key={k} className="inp" value={s} onChange={e => setEdit(x => ({ ...x, [i.id]: x[i.id].map((y, j) => j === k ? e.target.value : y) }))} />)}<div className="row"><button className="btn sm" onClick={() => saveSealed(i.id)}>Save</button><button className="btn ghost sm" onClick={() => setEdit(x => { const n = { ...x }; delete n[i.id]; return n; })}>Cancel</button></div></div>
            : <div className="col" style={{ gap: 4 }}>{i.sealed.map((s, k) => <div key={k} className="seal" style={{ marginTop: 0 }}><span>🔒</span><span className="small">{s}</span></div>)}{!i.reserved && i.status !== 'RETURNED' && <button className="tiny b" style={{ color: 'var(--teal)', textAlign: 'left' }} onClick={() => setEdit(x => ({ ...x, [i.id]: [...i.sealed, '', ''].slice(0, 2) }))}>Edit sealed details</button>}</div>)}
          {i.status === 'AWAITING_DROPOFF' && <button className="btn sm" onClick={() => post(`/api/items/${i.id}/checkin`, {}, `${i.code} checked in`)}>Check in (finder handed it over)</button>}
        </div>)}</div>
      </div>
    </div>
  );
}
