'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import CodeVerify from '@/components/CodeVerify';
import { api, fmtTime, mad, STATUS_LABEL, statusToTone } from '@/components/api';
import { useApp } from '@/components/Shell';
import { CONTROL_CLASS, Empty, Emoji, Loading, Panel, Pill } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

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
  if (!me || !d) return <Loading />;
  const items = d.items.filter(i => filter === 'all' ? true : filter === 'awaiting' ? i.status === 'AWAITING_DROPOFF' : !['RETURNED'].includes(i.status));
  const stats: [string, number][] = [['in custody', d.items.filter(i => i.status === 'CUSTODY').length], ['awaiting drop-off', d.items.filter(i => i.status === 'AWAITING_DROPOFF').length], ['active handovers', d.handovers.length]];
  const stopEditing = (id: string) => setEdit(x => { const n = { ...x }; delete n[id]; return n; });
  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Release an item" emoji="handshake">
          <p className="text-sm text-muted-foreground">Ask the owner (or their proxy) for the 6-digit code or scan their QR. Check the item against its photo, then release.</p>
          <CodeVerify onDone={load} />
        </Panel>
        <Panel title={me.role === 'ADMIN' ? 'All points' : d.points[0]?.name} emoji="pin">
          {me.role !== 'ADMIN' && <p className="text-sm text-muted-foreground">{d.points[0]?.hours}</p>}
          <div className="grid grid-cols-3 gap-2">{stats.map(([label, value]) => <div key={label} className="rounded-2xl bg-secondary p-3"><div className="text-3xl font-bold">{value}</div><div className="text-xs text-muted-foreground">{label}</div></div>)}</div>
          <Button asChild size="sm" className="self-start"><Link href="/found">Log an item handed in here</Link></Button>
        </Panel>
      </div>
      {d.handovers.length > 0 && <Panel title="Active handovers" emoji="box">
        <ul className="flex flex-col divide-y">{d.handovers.map(h => <li key={h.reportId} className="flex flex-wrap items-center gap-2 py-2 text-sm">
          <b>{h.itemCode}</b>
          <span>{h.mode.replace('_', ' ').toLowerCase()}{h.proxyName ? ` · ${h.proxyName}` : ''}{h.to ? ` → ${h.to}` : ''}</span>
          <span className="text-muted-foreground">{mad(h.totalMad)}</span>
          <Pill tone={h.escrowState === 'DISPUTED' ? 'red' : 'teal'}>{h.escrowState === 'DISPUTED' ? 'disputed' : 'held'}</Pill>
          <span className="text-muted-foreground">{STATUS_LABEL[h.itemStatus]}{h.deliveredAt ? ' · delivered' : ''}</span>
          <div className="ml-auto flex gap-2">
            {h.outgoing && h.mode === 'TRANSFER' && <Button size="sm" onClick={() => post(`/api/reports/${h.reportId}/handover`, { action: 'transfer-sent' }, 'Marked as sent')}>Mark sent</Button>}
            {h.incoming && <Button size="sm" onClick={() => post(`/api/reports/${h.reportId}/handover`, { action: 'transfer-received' }, 'Checked in')}>Received</Button>}
            {h.mode === 'COURIER' && h.itemStatus === 'CUSTODY' && <Button size="sm" onClick={() => post(`/api/reports/${h.reportId}/handover`, { action: 'courier-dispatched' }, 'Handed to courier')}>Handed to courier</Button>}
            {h.mode === 'COURIER' && h.itemStatus === 'IN_TRANSIT' && !h.deliveredAt && <Button size="sm" onClick={() => post(`/api/reports/${h.reportId}/handover`, { action: 'delivered' }, 'Marked delivered')}>Delivered</Button>}
            <Button asChild size="sm" variant="outline"><Link href={`/reports/${h.reportId}`}>Open</Link></Button>
          </div>
        </li>)}</ul>
      </Panel>}
      <Panel title="Items" emoji="clipboard" action={[['open', 'Open'], ['awaiting', 'Awaiting drop-off'], ['all', 'All']].map(([k, l]) => <Button key={k} size="sm" variant={filter === k ? 'default' : 'outline'} className="rounded-full" onClick={() => setFilter(k)}>{l}</Button>)}>
        {!items.length && <Empty emoji="box">No items here yet.</Empty>}
        <div className="grid gap-3 lg:grid-cols-2">{items.map(i => <div key={i.id} className="flex flex-col gap-2 rounded-2xl border p-3">
          <div className="flex items-center gap-2"><b>{i.code}</b>{me.role === 'ADMIN' && <span className="text-xs text-muted-foreground">{i.point}</span>}<Pill tone={statusToTone(i.status)} className="ml-auto">{i.reserved && i.status !== 'RETURNED' ? 'Owner verified' : STATUS_LABEL[i.status]}</Pill></div>
          <div className="flex items-start gap-3"><img src={i.photoUrl} alt="" className="size-28 rounded-2xl bg-muted object-contain" /><div className="min-w-0 flex-1 text-sm"><div className="font-semibold">{[i.category, i.colour, i.brand].filter(Boolean).join(' · ')}</div><div className="text-muted-foreground">{i.description}</div><div className="mt-1 text-xs text-muted-foreground">Found {fmtTime(i.foundAt)} by {i.finder} · {i.isDocument ? 'document' : mad(i.feeMad)} · {i.aiModel}</div></div></div>
          {!i.isDocument && (edit[i.id] ? <div className="flex flex-col gap-2">{edit[i.id].map((s, k) => <input key={k} className={CONTROL_CLASS} value={s} onChange={e => setEdit(x => ({ ...x, [i.id]: x[i.id].map((y, j) => j === k ? e.target.value : y) }))} />)}<div className="flex gap-2"><Button size="sm" onClick={() => saveSealed(i.id)}>Save</Button><Button size="sm" variant="outline" onClick={() => stopEditing(i.id)}>Cancel</Button></div></div>
            : <div className="flex flex-col gap-1">{i.sealed.map((s, k) => <div key={k} className="flex items-center gap-2 rounded-xl bg-secondary px-3 py-2 text-sm"><Emoji name="lock" size={18} />{s}</div>)}{!i.reserved && i.status !== 'RETURNED' && <Button variant="link" className="h-auto self-start p-0 text-xs" onClick={() => setEdit(x => ({ ...x, [i.id]: [...i.sealed, '', ''].slice(0, 2) }))}>Edit sealed details</Button>}</div>)}
          {i.status === 'AWAITING_DROPOFF' && <Button size="sm" onClick={() => post(`/api/items/${i.id}/checkin`, {}, `${i.code} checked in`)}>Check in (finder handed it over)</Button>}
        </div>)}</div>
      </Panel>
    </>
  );
}
