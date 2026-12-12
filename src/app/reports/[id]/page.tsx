'use client';
import { use, useCallback, useEffect, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import Chat from './Chat';
import Handover from './Handover';
import { api, fmtTime, STATUS_LABEL, statusToTone } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';
import { categoryToEmoji, CONTROL_CLASS, Emoji, Facts, Loading, Notice, Panel, Pill, Spinner, Steps } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';
import { Textarea } from '@/shadcn/ui/textarea';
import { cn } from '@/shadcn/utils';

type Cand = { label: string; item: null | { code: string; category: string; colour: string | null; brand: string | null; point: string; foundAt: number; status: string }; total: number; decision: string; level: string; semantic: number | null; parts: Record<string, number> };
type View = {
  viewer: 'OWNER' | 'OPERATOR' | 'FINDER';
  report: { id: string; code: string; status: string; proofStatus: string; createdAt: number; isStolen: boolean; isDocument: boolean; fraudFlag?: boolean; category: string | null; colour: string | null; brand: string | null; distinctiveMarks: string[]; inputText?: string; transcript?: string; translationEn?: string; translationFr?: string; detectedLang: string | null; hasAudio: boolean; locationMode: string; transport: string | null; homeCity?: string; lostCity?: string; pin: { lat: number; lon: number; radiusKm: number } | null; route: string[]; routeGeometry: [number, number][]; timeFrom: number; timeTo: number; followUps: { key: string; question: string }[]; day: number; level: string; ownerHandle: string };
  candidates: Cand[]; logs: { id: number; kind: string; title: string; detail: string; internal: boolean; at: number }[];
  weights: Record<string, number>; thresholds: { strong: number; watch: number };
};
const MODE: Record<string, string> = { MY_CITY: 'In my city', OTHER_CITY: 'In another city', TRIP: 'During a trip', NOT_SURE: 'Not sure (pin)' };
const DEC: Record<string, string> = { PROOF: 'Prove it', WATCH: 'Watch', IGNORE: 'Ignore' };
const JOURNEY = ['Reported', 'Searching', 'Prove it', 'Handover', 'Returned'];
const STATUS_TO_STEP: Record<string, number> = { NEEDS_INFO: 0, ACTIVE: 1, WATCH: 1, PROOF: 2, VERIFIED: 3, HANDOVER: 3, RETURNED: JOURNEY.length };
const STATUS_TO_NEXT_ACTION: Record<string, string> = {
  NEEDS_INFO: 'Answer the agent’s questions below so it can search properly.',
  ACTIVE: 'Nothing to do. The agent is searching and checks every new item.',
  WATCH: 'A weak candidate exists. The agent keeps watching for a better one.',
  PROOF: 'Describe the two private details only the owner would know.',
  VERIFIED: 'Choose how to collect your item.',
  HANDOVER: 'Follow the handover instructions and keep your code private.',
  RETURNED: 'Done. The item is back with its owner.',
};

export default function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { toast } = useApp(); const ref = useReference();
  const [v, setV] = useState<View | null>(null), [err, setErr] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [proof, setProof] = useState<{ status: string; attemptsLeft: number; prompts: string[] } | null>(null), [answer, setAnswer] = useState(''), [verdict, setVerdict] = useState<{ passed: boolean; feedback: string } | null>(null);
  const [busy, setBusy] = useState('');
  const load = useCallback(async () => { try { setV(await api<View>(`/api/reports/${id}`)); } catch (e) { setErr((e as Error).message); } }, [id]);
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (v?.viewer === 'OWNER' && v.report.status === 'PROOF') api(`/api/reports/${id}/proof`).then(setProof).catch(() => {}); }, [v?.report.status, v?.viewer, id]);
  const run = async (key: string, path: string, body: unknown, ok: string) => {
    setBusy(key);
    try { const r = await api(path, { body }); toast(ok); await load(); return r; } catch (e) { toast('Could not do that', (e as Error).message, true); } finally { setBusy(''); }
  };
  if (err) return <Notice tone="red">{err}</Notice>;
  if (!v) return <Loading />;
  const r = v.report, owner = v.viewer === 'OWNER', operator = v.viewer === 'OPERATOR';
  const searching = ['ACTIVE', 'WATCH', 'NEEDS_INFO'].includes(r.status);
  const verified = r.proofStatus === 'PASSED';

  const submitProof = async () => {
    setBusy('proof'); setVerdict(null);
    try { const g = await api(`/api/reports/${id}/proof`, { body: { answer } }); setVerdict(g); if (g.passed) toast('Ownership verified', 'Chat and handover are open.'); setAnswer(''); await load(); api(`/api/reports/${id}/proof`).then(setProof).catch(() => {}); }
    catch (e) { toast('Could not check', (e as Error).message, true); } finally { setBusy(''); }
  };

  const itemSummary = [r.category ? r.category.replace('_', ' ') : 'item not identified yet', r.colour, r.brand].filter(Boolean).join(' · ');
  const city = r.lostCity ?? (r.locationMode === 'MY_CITY' ? r.homeCity : null);
  const placeSummary = [MODE[r.locationMode], city, r.transport?.toLowerCase()].filter(Boolean).join(' · ');
  const reportRows: [string, React.ReactNode][] = [['Where', placeSummary]];
  if (r.route.length > 0) reportRows.push(['Route', r.route.join(' → ')]);
  if (r.pin) reportRows.push(['Pin', `${r.pin.lat.toFixed(4)}, ${r.pin.lon.toFixed(4)} · ${r.pin.radiusKm} km`]);
  if (r.detectedLang) reportRows.push(['Language', r.detectedLang]);
  if (r.transcript) reportRows.push(['Voice note', `“${r.transcript}”`]);
  if (r.inputText) reportRows.push(['Text', `“${r.inputText}”`]);
  if (r.translationEn) reportRows.push(['English', r.translationEn]);
  if (r.translationFr) reportRows.push(['Français', r.translationFr]);

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          <Emoji name={categoryToEmoji(r.category)} size={40} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><span className="text-xl font-bold">{r.code}</span><Pill tone={statusToTone(r.status)}>{STATUS_LABEL[r.status] || r.status}</Pill>{r.isStolen && <Pill tone="red">Stolen</Pill>}{r.isDocument && <Pill tone="blue">Documents lane</Pill>}{operator && r.fraudFlag && <Pill tone="red">Anti-fraud flag</Pill>}</div>
            <div className="text-sm text-muted-foreground">{itemSummary}{r.distinctiveMarks.length ? ` · ${r.distinctiveMarks.join(', ')}` : ''}</div>
          </div>
          <div className="text-sm sm:text-right"><div className="font-semibold">Day {r.day} · {r.level === 'LOCAL' ? 'local search' : r.level === 'REGION' ? 'region' : 'all of Morocco'}</div><div className="text-muted-foreground">Lost between {fmtTime(r.timeFrom)} and {fmtTime(r.timeTo)}</div></div>
        </div>
        {r.status in STATUS_TO_STEP && <>
          <div className="border-t pt-3"><Steps steps={JOURNEY} current={STATUS_TO_STEP[r.status]} /></div>
          {owner && <p className="rounded-xl bg-mint px-3 py-2 text-sm text-mint-ink"><b>Next:</b> {STATUS_TO_NEXT_ACTION[r.status]}</p>}
        </>}
      </Panel>

      {r.status === 'DOCUMENT_ROUTED' && <Notice tone="blue" emoji="card" title="Your document was found and routed to the authorities">Identity and bank documents are never shown or handed over through REVIA. Collect it through the official desk (police / DGSN or your bank) with proof of identity. No fee.</Notice>}
      {r.isStolen && owner && <Notice tone="red" emoji="siren" title="Stolen, not lost">File a complaint with the police (or Gendarmerie). REVIA keeps watching at 0 MAD and flags the case for anti-fraud review.</Notice>}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          {owner && r.status === 'NEEDS_INFO' && <Panel title="The agent needs a bit more" icon="ai">
            {r.followUps.map(q => <label key={q.key} className="flex flex-col gap-1.5"><span className="w-fit rounded-2xl rounded-bl-sm bg-secondary px-3 py-2 text-sm">{q.question}</span><input className={CONTROL_CLASS} value={answers[q.key] || ''} onChange={e => setAnswers(a => ({ ...a, [q.key]: e.target.value }))} placeholder="Your answer (any language)" /></label>)}
            <Button className="h-10" disabled={busy === 'ans' || !Object.values(answers).some(Boolean)} onClick={() => run('ans', `/api/reports/${id}/answers`, { answers }, 'Thanks, searching again')}>{busy === 'ans' ? <Spinner /> : 'Send answers'}</Button>
          </Panel>}

          {owner && r.status === 'PROOF' && proof && <Panel title="Prove it" icon="key" className="border-2 border-primary" action={<Pill tone="sand">{proof.status === 'LOCKED' ? 'Locked' : `${proof.attemptsLeft} attempt${proof.attemptsLeft === 1 ? '' : 's'} left`}</Pill>}>
            <p className="text-sm">A strong candidate is in custody. Nothing about it is shown until you prove it is yours.</p>
            {proof.prompts.map((p, i) => <div key={i} className="w-fit rounded-2xl rounded-bl-sm bg-secondary px-3 py-2 text-sm">{p}</div>)}
            {proof.status === 'PENDING' ? <><Textarea className="min-h-24 rounded-xl" value={answer} onChange={e => setAnswer(e.target.value)} placeholder="e.g. There is a small Real Madrid sticker on the back of the case and my initials M.E. scratched inside the lid." />
              <Button className="h-11 text-base" disabled={busy === 'proof' || answer.trim().length < 8} onClick={submitProof}>{busy === 'proof' ? <><Spinner /> Checking…</> : 'Check my answer'}</Button></>
              : <Notice tone="red">Too many failed attempts on this report. Visit a REVIA Point with proof of ownership.</Notice>}
            {verdict && <Notice tone={verdict.passed ? 'teal' : 'red'} emoji={verdict.passed ? 'party' : undefined}>{verdict.feedback}</Notice>}
          </Panel>}

          {verified && <Handover reportId={id} onChange={load} />}
          {verified && <Chat reportId={id} />}

          <Panel title="Report" icon="clipboard">
            <Facts rows={reportRows} />
            {r.hasAudio && <audio controls src={`/api/reports/${id}/audio`} className="w-full" />}
            {ref && (r.routeGeometry.length > 0 || r.pin) && <LazyMap tileUrl={ref.tileUrl} height={260} lines={r.routeGeometry.length ? [{ coords: r.routeGeometry, weight: 5 }] : []} circles={r.pin ? [{ lat: r.pin.lat, lon: r.pin.lon, radiusKm: r.pin.radiusKm }] : []} points={r.pin ? [{ id: 'pin', lat: r.pin.lat, lon: r.pin.lon, color: '#E5484D', label: 'Your pin' }] : []} fit={r.routeGeometry.length ? r.routeGeometry : r.pin ? [[r.pin.lat, r.pin.lon]] : undefined} />}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {(owner || operator) && searching && <Panel title="Widening" icon="map">
            <p className="text-sm text-muted-foreground">Day 1 searches the route or city, day 3 the region, day 7 all of Morocco. New items are checked automatically (Watch mode). For testing, move the clock forward:</p>
            <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('w3', `/api/reports/${id}/widen`, { day: 3 }, 'Widened to the region')}>Simulate Day +3 widening</Button><Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('w7', `/api/reports/${id}/widen`, { day: 7 }, 'Widened to all of Morocco')}>Simulate Day +7 widening</Button><Button variant="outline" size="sm" disabled={!!busy} onClick={() => run('re', `/api/reports/${id}/rerun`, {}, 'Agent re-run')}>Re-run now</Button></div>
          </Panel>}
          {v.candidates.length > 0 && <Panel title="Scored candidates" icon="scale" action={<span className="text-xs text-muted-foreground">≥ {v.thresholds.strong} Prove it · ≥ {v.thresholds.watch} Watch</span>}>
            {v.candidates.map(c => <div key={c.label} className="flex flex-col gap-1 border-b pb-3 last:border-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{c.label}</span>{c.item && <span className="text-xs text-muted-foreground">{[c.item.category, c.item.colour, c.item.brand].filter(Boolean).join(' · ')} · {c.item.point}</span>}<Pill tone={c.decision === 'PROOF' ? 'teal' : c.decision === 'WATCH' ? 'sand' : 'gray'} className="ml-auto">{c.total.toFixed(2)} · {DEC[c.decision]}</Pill></div>
              {Object.entries(c.parts).map(([k, val]) => <div key={k} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2 text-xs"><span className="text-muted-foreground">{k} ×{v.weights[k]}</span><div className="h-2 overflow-hidden rounded-full bg-muted"><div className={cn('h-full rounded-full', val >= 0.8 ? 'bg-primary' : val >= 0.5 ? 'bg-sand' : 'bg-muted-foreground/40')} style={{ width: `${val * 100}%` }} /></div><span className="font-semibold">{val.toFixed(2)}</span></div>)}
              {c.semantic != null && <div className="text-xs text-muted-foreground">semantic similarity {c.semantic.toFixed(2)} (blended)</div>}
            </div>)}
          </Panel>}
          <Panel title="Agent console" icon="ai" action={<span className="text-xs text-muted-foreground">{operator ? 'operator view (internal lines shown)' : 'live'}</span>}>
            <ol className="flex flex-col divide-y">{[...v.logs].reverse().map(l => <li key={l.id} className="flex animate-in items-start gap-3 py-2.5 fade-in slide-in-from-bottom-2">
              <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-xl font-bold', l.kind === 'DECISION' ? 'bg-primary text-primary-foreground' : l.kind === 'WARN' ? 'bg-danger-soft text-danger-ink' : 'bg-secondary')}>{l.kind === 'DECISION' ? '✓' : l.kind === 'WARN' ? '!' : 'i'}</span>
              <div className="min-w-0 flex-1"><div className="text-sm font-semibold">{l.title}{l.internal && <Pill tone="gray" className="ml-1.5">internal</Pill>}</div>{l.detail && <div className="text-xs text-muted-foreground">{l.detail}</div>}</div>
              <time className="font-mono text-xs text-muted-foreground">{new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
            </li>)}</ol>
          </Panel>
        </div>
      </div>
    </>
  );
}
