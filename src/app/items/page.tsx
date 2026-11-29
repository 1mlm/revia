'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtTime, mad, STATUS_LABEL, statusToTone } from '@/components/api';
import { Empty, Loading, Notice, Panel, Pill } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

type Row = { id: string; code: string; status: string; categoryLabel: string; colour: string | null; brand: string | null; isDocument: boolean; feeMad: number; foundAt: number; reserved: boolean; reportId: string | null; point: string };

export default function Items() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { api('/api/items').then(r => setRows(r.items)); }, []);
  if (!rows) return <Loading />;
  if (!rows.length) return <Empty emoji="box">You have not logged any found item. <Link className="font-semibold text-primary" href="/found">Log one</Link></Empty>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(i => (
        <Panel key={i.id} title={i.code} action={<Pill tone={statusToTone(i.status)}>{i.status === 'RETURNED' ? 'Returned' : i.reserved ? 'Owner verified' : STATUS_LABEL[i.status]}</Pill>}>
          <img src={`/api/items/${i.id}/photo`} alt="" className="h-40 rounded-2xl bg-muted object-contain" />
          <div className="text-sm font-medium">{[i.categoryLabel, i.colour, i.brand].filter(Boolean).join(' · ')}</div>
          <div className="text-xs text-muted-foreground">Found {fmtTime(i.foundAt)} · {i.point} · {i.isDocument ? 'free (document)' : mad(i.feeMad)}</div>
          {i.status === 'AWAITING_DROPOFF' && <Notice tone="sand">Drop it at {i.point} and show the code {i.code}.</Notice>}
          {i.reserved && i.reportId && i.status !== 'RETURNED' && <Button asChild><Link href={`/reports/${i.reportId}`}>Open chat & handover</Link></Button>}
        </Panel>
      ))}
    </div>
  );
}
