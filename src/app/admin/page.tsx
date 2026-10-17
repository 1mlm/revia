'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtTime, mad } from '@/components/api';
import { useApp } from '@/components/Shell';

type O = { ai: { configured: boolean; provider?: string; model?: string }; payments: string; counts: { users: number; items: number; reports: number }; flagged: { id: string; username: string; name: string }[]; disputes: { reportId: string; mode: string; totalMad: number; updatedAt: number }[]; fraud: { id: string; code: string; status: string; isStolen: boolean; proofStatus: string }[]; pendingPoints: { id: string; name: string; hours: string; venueName: string | null }[] };
export default function Admin() {
  const { toast } = useApp();
  const [o, setO] = useState<O | null>(null);
  const load = () => api('/api/admin/overview').then(setO).catch(e => toast('Could not load', e.message, true));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const call = async (p: Promise<unknown>, ok: string) => { try { await p; toast(ok); load(); } catch (e) { toast('Failed', (e as Error).message, true); } };
  if (!o) return <div className="row mut"><span className="spin dk" /> Loading…</div>;
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="grid g4">
        <div className="card"><div className="lbl">AI</div><div className="b">{o.ai.configured ? `${o.ai.provider} · ${o.ai.model}` : 'Not configured'}</div></div>
        <div className="card"><div className="lbl">Payments</div><div className="small b">{o.payments}</div></div>
        <div className="card"><div className="lbl">Users · items · reports</div><div className="kpi">{o.counts.users} · {o.counts.items} · {o.counts.reports}</div></div>
        <div className="card"><div className="lbl">Open disputes</div><div className="kpi">{o.disputes.length}</div></div>
      </div>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="card col" style={{ gap: 8 }}><div className="ct">Disputes</div>{!o.disputes.length && <div className="small mut">None.</div>}{o.disputes.map(d => <div key={d.reportId} className="ln"><div className="grow small"><Link className="b" href={`/reports/${d.reportId}`}>{d.mode.replace('_', ' ').toLowerCase()}</Link> · {mad(d.totalMad)} · {fmtTime(d.updatedAt)}</div><button className="btn sm" onClick={() => call(api(`/api/reports/${d.reportId}/handover`, { body: { action: 'resolve', outcome: 'release' } }), 'Released')}>Release</button><button className="btn ghost sm" onClick={() => call(api(`/api/reports/${d.reportId}/handover`, { body: { action: 'resolve', outcome: 'refund' } }), 'Refunded')}>Refund</button></div>)}</div>
        <div className="card col" style={{ gap: 8 }}><div className="ct">Flagged accounts</div><div className="tiny mut">Flagged after 3 failed ownership checks.</div>{!o.flagged.length && <div className="small mut">None.</div>}{o.flagged.map(u => <div key={u.id} className="ln"><div className="grow small b">{u.username} <span className="mut">({u.name})</span></div><button className="btn ghost sm" onClick={() => call(api('/api/admin/overview', { body: { action: 'unflag', userId: u.id } }), 'Unflagged')}>Clear flag</button></div>)}</div>
        <div className="card col" style={{ gap: 8 }}><div className="ct">Points waiting for approval</div>{!o.pendingPoints.length && <div className="small mut">None.</div>}{o.pendingPoints.map(p => <div key={p.id} className="ln"><div className="grow small"><b>{p.name}</b> · {p.venueName} · {p.hours}</div><button className="btn sm" onClick={() => call(api(`/api/points/${p.id}`, { method: 'PATCH', body: { active: true } }), 'Approved')}>Approve</button></div>)}<Link href="/venue" className="tiny b" style={{ color: 'var(--teal)' }}>Add a point →</Link></div>
        <div className="card col" style={{ gap: 8 }}><div className="ct">Anti-fraud flags</div>{!o.fraud.length && <div className="small mut">None.</div>}{o.fraud.map(f => <div key={f.id} className="ln small"><Link className="b grow" href={`/reports/${f.id}`}>{f.code}</Link>{f.isStolen && <span className="chip red">stolen</span>}{f.proofStatus === 'LOCKED' && <span className="chip sand">proof locked</span>}</div>)}</div>
      </div>
    </div>
  );
}
