'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, fmtTime, STATUS_LABEL, statusToTone } from '@/components/api';
import { useApp } from '@/components/Shell';
import { Emoji, Empty, Loading, Panel, Pill } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

type Row = { id: string; code: string; status: string; categoryLabel: string; colour: string | null; brand: string | null; createdAt: number; isStolen: boolean; isDocument: boolean; mine: boolean };

function ReportList({ rows, empty }: { rows: Row[] | null; empty: React.ReactNode }) {
  if (!rows) return <Loading />;
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map(r => (
        <li key={r.id}>
          <Link href={`/reports/${r.id}`} className="wiggle-on-hover flex items-center gap-3 rounded-2xl border p-3 transition hover:bg-muted/50">
            <Emoji name={r.isDocument ? 'card' : 'box'} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{r.code}</span>
              <span className="block text-sm text-muted-foreground">{[r.categoryLabel, r.colour, r.brand].filter(Boolean).join(' · ')} · {fmtTime(r.createdAt)}</span>
            </span>
            {r.isStolen && <Pill tone="red">stolen</Pill>}
            <Pill tone={statusToTone(r.status)}>{STATUS_LABEL[r.status] || r.status}</Pill>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Reports() {
  const { me } = useApp();
  const [mine, setMine] = useState<Row[] | null>(null), [ops, setOps] = useState<Row[] | null>(null);
  useEffect(() => { if (!me) return; api('/api/reports').then(r => setMine(r.reports)); if (me.role !== 'MEMBER') api('/api/reports?scope=ops').then(r => setOps(r.reports)); }, [me]);
  return (
    <>
      <Panel title="My loss reports" emoji="clipboard" action={<Button asChild size="sm"><Link href="/lost">New report</Link></Button>}>
        <ReportList rows={mine} empty={<>No reports yet. <Link href="/lost" className="font-semibold text-primary">Report a lost item</Link></>} />
      </Panel>
      {me && me.role !== 'MEMBER' && <Panel title={`Reports with candidates at ${me.role === 'ADMIN' ? 'any point' : 'your points'}`} emoji="scale"><ReportList rows={ops} empty="No reports are matched to items at your points." /></Panel>}
    </>
  );
}
