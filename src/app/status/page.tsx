'use client';
import { useEffect, useState } from 'react';
import { api, fmtTime } from '@/components/api';
import { Loading, Notice, Panel, Pill } from '@/components/ui';
import { cn } from '@/shadcn/utils';

type K = {
  errorRate: { total: number; errors: number; rate: number | null; windowH: number; worryAbove: number; hourly: { hour: number; total: number; errors: number }[] };
  evalPass: { latest: null | { evalName: string; passed: number; total: number; at: number; model: string; commit: string; runs: { run: number; passed: boolean; detail: string }[] }; worryBelow: number; history: { at: number; passed: number; total: number }[] };
};
const pct = (x: number) => `${(x * 100).toFixed(x < 0.1 ? 2 : 1)}%`;

/** Public monitoring board: exactly two KPIs. */
export default function Status() {
  const [k, setK] = useState<K | null>(null), [err, setErr] = useState('');
  const load = () => api<K>('/api/metrics/kpis').then(x => { setK(x); setErr(''); }).catch(e => setErr(e.message));
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);
  if (err) return <Notice tone="red">{err}</Notice>;
  if (!k) return <Loading />;
  const e = k.errorRate, v = k.evalPass, L = v.latest;
  const eBad = e.rate != null && e.rate > e.worryAbove, vBad = !!L && L.passed / L.total < v.worryBelow;
  const nowH = Math.floor(Date.now() / 3600e3);
  const slots = Array.from({ length: 24 }, (_, i) => { const hour = (nowH - 23 + i) * 3600e3; return e.hourly.find(h => h.hour === hour) || { hour, total: 0, errors: 0 }; });
  const maxT = Math.max(1, ...slots.map(h => h.total));
  return (
    <>
      <p className="text-sm text-muted-foreground">Refreshes every 30 seconds · aggregates only, no personal data</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`API error rate (last ${e.windowH} h)`} emoji="chart" action={<Pill tone="sky">Technical KPI</Pill>} className={eBad ? 'border-destructive' : undefined}>
          <div className={cn('text-6xl font-bold', e.rate == null ? 'text-muted-foreground' : eBad ? 'text-destructive' : 'text-primary')}>{e.rate == null ? '—' : pct(e.rate)}</div>
          <p className="text-sm text-muted-foreground">{e.errors} server errors out of {e.total} API requests</p>
          <div className="flex h-16 items-end gap-0.5">{slots.map(h => <div key={h.hour} title={`${fmtTime(h.hour)} · ${h.total} requests · ${h.errors} errors`} className={cn('min-h-0.5 flex-1 rounded-sm', h.errors ? 'bg-destructive' : h.total ? 'bg-primary' : 'bg-border')} style={{ height: `${(h.total / maxT) * 100}%` }} />)}</div>
          <p className="text-sm"><b>Measures:</b> the share of API requests that fail with a server error (HTTP 5xx), so a crash or a broken dependency shows up at once. “AI busy” answers from the free tier are not counted.</p>
          <p className="text-sm"><b>Worries us if:</b> it goes above {pct(e.worryAbove)}, i.e. more than 1 request in 50 fails.</p>
        </Panel>
        <Panel title="Prove it eval pass rate" emoji="robot" action={<Pill tone="lilac">Agent KPI</Pill>} className={vBad ? 'border-destructive' : undefined}>
          <div className={cn('text-6xl font-bold', !L ? 'text-muted-foreground' : vBad ? 'text-destructive' : 'text-primary')}>{L ? `${L.passed} / ${L.total}` : '—'}</div>
          <p className="text-sm text-muted-foreground">{L ? `${L.evalName} · ${fmtTime(L.at)} · ${L.model}${L.commit ? ` · ${L.commit}` : ''}` : 'No eval run posted yet. Run the eval workflow.'}</p>
          {L && <div className="flex flex-wrap gap-1.5">{L.runs.map(r => <span key={r.run} title={r.detail}><Pill tone={r.passed ? 'teal' : 'red'}>Run {r.run}: {r.passed ? 'pass' : 'fail'}</Pill></span>)}</div>}
          {v.history.length > 1 && <p className="text-xs text-muted-foreground">Previous batches: {v.history.map(h => `${h.passed}/${h.total}`).join(' · ')}</p>}
          <p className="text-sm"><b>Measures:</b> in 5 runs of the same case, how often the agent gets all seven claimants right: it unlocks the item for the real owner (English mix, Darija, French) and refuses an impostor, a guesser, someone who knows only one of the two details, and a prompt-injection attempt.</p>
          <p className="text-sm"><b>Worries us if:</b> it drops below 4 / 5, because one wrong unlock hands an item to the wrong person.</p>
        </Panel>
      </div>
    </>
  );
}
