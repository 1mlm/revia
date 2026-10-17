'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtTime, STATUS_LABEL, statusChip } from '@/components/api';
import { useApp } from '@/components/Shell';

type Row = { id: string; code: string; status: string; categoryLabel: string; colour: string | null; brand: string | null; createdAt: number; isStolen: boolean; isDocument: boolean; mine: boolean };
export default function Reports() {
  const { me } = useApp();
  const [mine, setMine] = useState<Row[] | null>(null), [ops, setOps] = useState<Row[] | null>(null);
  useEffect(() => { if (!me) return; api('/api/reports').then(r => setMine(r.reports)); if (me.role !== 'MEMBER') api('/api/reports?scope=ops').then(r => setOps(r.reports)); }, [me]);
  const List = ({ rows, empty }: { rows: Row[] | null; empty: React.ReactNode }) => !rows ? <div className="row mut"><span className="spin dk" /> Loading…</div> : !rows.length ? <div className="empty">{empty}</div> :
    <table className="tbl"><thead><tr><th>Report</th><th>Item</th><th>Status</th><th>Created</th></tr></thead><tbody>{rows.map(r => <tr key={r.id}><td><Link className="b" style={{ color: 'var(--teal)' }} href={`/reports/${r.id}`}>{r.code}</Link></td><td>{[r.categoryLabel, r.colour, r.brand].filter(Boolean).join(' · ')}{r.isStolen && <span className="chip red" style={{ marginLeft: 6 }}>stolen</span>}{r.isDocument && <span className="chip blue" style={{ marginLeft: 6 }}>document</span>}</td><td><span className={statusChip(r.status)}>{STATUS_LABEL[r.status] || r.status}</span></td><td className="mut">{fmtTime(r.createdAt)}</td></tr>)}</tbody></table>;
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="card"><div className="row" style={{ marginBottom: 10 }}><div className="ct">My loss reports</div><Link href="/lost" className="btn sm right">New report</Link></div><List rows={mine} empty={<>No reports yet. <Link href="/lost" className="b">Report a lost item</Link></>} /></div>
      {me && me.role !== 'MEMBER' && <div className="card"><div className="ct" style={{ marginBottom: 10 }}>Reports with candidates at {me.role === 'ADMIN' ? 'any point' : 'your points'}</div><List rows={ops} empty="No reports are matched to items at your points." /></div>}
    </div>
  );
}
