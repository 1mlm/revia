'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtTime, mad, STATUS_LABEL, statusChip } from '@/components/api';

type Row = { id: string; code: string; status: string; categoryLabel: string; colour: string | null; brand: string | null; isDocument: boolean; feeMad: number; foundAt: number; reserved: boolean; reportId: string | null; point: string };
export default function Items() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { api('/api/items').then(r => setRows(r.items)); }, []);
  if (!rows) return <div className="row mut"><span className="spin dk" /> Loading…</div>;
  if (!rows.length) return <div className="empty">You have not logged any found item. <Link className="b" href="/found">Log one</Link></div>;
  return (
    <div className="grid g3">{rows.map(i => (
      <div key={i.id} className="card col" style={{ gap: 8 }}>
        <div className="row"><span className="b">{i.code}</span><span className={`${statusChip(i.status)} right`}>{i.status === 'RETURNED' ? 'Returned' : i.reserved ? 'Owner verified' : STATUS_LABEL[i.status]}</span></div>
        <img src={`/api/items/${i.id}/photo`} alt="" style={{ height: 150, objectFit: 'contain', background: '#F7FAF9', borderRadius: 12 }} />
        <div className="small">{[i.categoryLabel, i.colour, i.brand].filter(Boolean).join(' · ')}</div>
        <div className="tiny mut">Found {fmtTime(i.foundAt)} · {i.point} · {i.isDocument ? 'free (document)' : mad(i.feeMad)}</div>
        {i.status === 'AWAITING_DROPOFF' && <div className="notice sand tiny">Drop it at {i.point} and show the code {i.code}.</div>}
        {i.reserved && i.reportId && i.status !== 'RETURNED' && <Link className="btn sm" href={`/reports/${i.reportId}`}>Open chat & handover</Link>}
      </div>))}</div>
  );
}
