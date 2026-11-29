'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtTime, mad } from '@/components/api';
import { useApp } from '@/components/Shell';
import { Loading, Panel, Pill } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

type O = { ai: { configured: boolean; provider?: string; model?: string }; payments: string; counts: { users: number; items: number; reports: number }; flagged: { id: string; username: string; name: string }[]; disputes: { reportId: string; mode: string; totalMad: number; updatedAt: number }[]; fraud: { id: string; code: string; status: string; isStolen: boolean; proofStatus: string }[]; pendingPoints: { id: string; name: string; hours: string; venueName: string | null }[] };
export default function Admin() {
  const { toast } = useApp();
  const [o, setO] = useState<O | null>(null);
  const load = () => api('/api/admin/overview').then(setO).catch(e => toast('Could not load', e.message, true));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const call = async (p: Promise<unknown>, ok: string) => { try { await p; toast(ok); load(); } catch (e) { toast('Failed', (e as Error).message, true); } };
  if (!o) return <Loading />;
  const totals = [['AI', o.ai.configured ? `${o.ai.provider} · ${o.ai.model}` : 'Not configured'], ['Payments', o.payments], ['Users · items · reports', `${o.counts.users} · ${o.counts.items} · ${o.counts.reports}`], ['Open disputes', String(o.disputes.length)]];
  const rowClass = 'flex flex-wrap items-center gap-2 py-2 text-sm';
  const none = <p className="text-sm text-muted-foreground">None.</p>;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{totals.map(([label, value]) => <Panel key={label}><div className="text-sm text-muted-foreground">{label}</div><div className="font-semibold">{value}</div></Panel>)}</div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Disputes" emoji="scale">{!o.disputes.length && none}<ul className="divide-y">{o.disputes.map(d => <li key={d.reportId} className={rowClass}><span className="min-w-0 flex-1"><Link className="font-semibold text-primary" href={`/reports/${d.reportId}`}>{d.mode.replace('_', ' ').toLowerCase()}</Link> · {mad(d.totalMad)} · {fmtTime(d.updatedAt)}</span><Button size="sm" onClick={() => call(api(`/api/reports/${d.reportId}/handover`, { body: { action: 'resolve', outcome: 'release' } }), 'Released')}>Release</Button><Button size="sm" variant="outline" onClick={() => call(api(`/api/reports/${d.reportId}/handover`, { body: { action: 'resolve', outcome: 'refund' } }), 'Refunded')}>Refund</Button></li>)}</ul></Panel>
        <Panel title="Flagged accounts" emoji="siren"><p className="text-xs text-muted-foreground">Flagged after 3 failed ownership checks.</p>{!o.flagged.length && none}<ul className="divide-y">{o.flagged.map(u => <li key={u.id} className={rowClass}><span className="min-w-0 flex-1 font-semibold">{u.username} <span className="text-muted-foreground">({u.name})</span></span><Button size="sm" variant="outline" onClick={() => call(api('/api/admin/overview', { body: { action: 'unflag', userId: u.id } }), 'Unflagged')}>Clear flag</Button></li>)}</ul></Panel>
        <Panel title="Points waiting for approval" emoji="pin">{!o.pendingPoints.length && none}<ul className="divide-y">{o.pendingPoints.map(p => <li key={p.id} className={rowClass}><span className="min-w-0 flex-1"><b>{p.name}</b> · {p.venueName} · {p.hours}</span><Button size="sm" onClick={() => call(api(`/api/points/${p.id}`, { method: 'PATCH', body: { active: true } }), 'Approved')}>Approve</Button></li>)}</ul><Link href="/venue" className="text-sm font-semibold text-primary">Add a point →</Link></Panel>
        <Panel title="Anti-fraud flags" emoji="shield">{!o.fraud.length && none}<ul className="divide-y">{o.fraud.map(f => <li key={f.id} className={rowClass}><Link className="flex-1 font-semibold text-primary" href={`/reports/${f.id}`}>{f.code}</Link>{f.isStolen && <Pill tone="red">stolen</Pill>}{f.proofStatus === 'LOCKED' && <Pill tone="sun">proof locked</Pill>}</li>)}</ul></Panel>
      </div>
    </>
  );
}
