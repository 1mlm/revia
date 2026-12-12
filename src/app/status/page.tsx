'use client';
import { useEffect, useState } from 'react';
import { api, fmtTime } from '@/components/api';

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
  if (err) return <div className="notice red">{err}</div>;
  if (!k) return <div className="row mut"><span className="spin dk" /> Loading…</div>;
  const e = k.errorRate, v = k.evalPass, L = v.latest;
  const eBad = e.rate != null && e.rate > e.worryAbove, vBad = !!L && L.passed / L.total < v.worryBelow;
  const nowH = Math.floor(Date.now() / 3600e3);
  const slots = Array.from({ length: 24 }, (_, i) => { const hour = (nowH - 23 + i) * 3600e3; return e.hourly.find(h => h.hour === hour) || { hour, total: 0, errors: 0 }; });
  const maxT = Math.max(1, ...slots.map(h => h.total));
  return (
    <div className="col" style={{ gap: 18, maxWidth: 1100 }}>
      <div className="small mut">Refreshes every 30 seconds · aggregates only, no personal data</div>
      <div className="grid g2" style={{ alignItems: 'stretch' }}>
        <div className="card col" style={{ gap: 10, borderColor: eBad ? 'var(--red)' : undefined }}>
          <div className="lbl">Technical KPI</div>
          <div className="ct" style={{ fontSize: 20 }}>API error rate (last {e.windowH} h)</div>
          <div className="kpi" style={{ fontSize: 54, color: e.rate == null ? 'var(--mut)' : eBad ? 'var(--red)' : 'var(--teal)' }}>{e.rate == null ? '—' : pct(e.rate)}</div>
          <div className="small mut">{e.errors} server errors out of {e.total} API requests</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 60 }}>{slots.map(h => <div key={h.hour} title={`${fmtTime(h.hour)} · ${h.total} requests · ${h.errors} errors`} style={{ flex: 1, height: `${(h.total / maxT) * 100}%`, minHeight: 2, background: h.errors ? 'var(--red)' : h.total ? 'var(--teal2)' : 'var(--line)', borderRadius: 2 }} />)}</div>
          <div className="small"><b>Measures:</b> the share of API requests that fail with a server error (HTTP 5xx), so a crash or a broken dependency shows up at once. “AI busy” answers from the free tier are not counted.</div>
          <div className="small"><b>Worries us if:</b> it goes above {pct(e.worryAbove)}, i.e. more than 1 request in 50 fails.</div>
        </div>
        <div className="card col" style={{ gap: 10, borderColor: vBad ? 'var(--red)' : undefined }}>
          <div className="lbl">Agent KPI</div>
          <div className="ct" style={{ fontSize: 20 }}>Prove it eval pass rate</div>
          <div className="kpi" style={{ fontSize: 54, color: !L ? 'var(--mut)' : vBad ? 'var(--red)' : 'var(--teal)' }}>{L ? `${L.passed} / ${L.total}` : '—'}</div>
          <div className="small mut">{L ? `${L.evalName} · ${fmtTime(L.at)} · ${L.model}${L.commit ? ` · ${L.commit}` : ''}` : 'No eval run posted yet. Run the eval workflow.'}</div>
          {L && <div className="row wrap" style={{ gap: 6 }}>{L.runs.map(r => <span key={r.run} className={`chip ${r.passed ? '' : 'red'}`} title={r.detail}>Run {r.run}: {r.passed ? 'pass' : 'fail'}</span>)}</div>}
          {v.history.length > 1 && <div className="tiny mut">Previous batches: {v.history.map(h => `${h.passed}/${h.total}`).join(' · ')}</div>}
          <div className="small"><b>Measures:</b> in 5 runs of the same case, how often the agent gets all seven claimants right: it unlocks the item for the real owner (English mix, Darija, French) and refuses an impostor, a guesser, someone who knows only one of the two details, and a prompt-injection attempt.</div>
          <div className="small"><b>Worries us if:</b> it drops below 4 / 5, because one wrong unlock hands an item to the wrong person.</div>
        </div>
      </div>
    </div>
  );
}
