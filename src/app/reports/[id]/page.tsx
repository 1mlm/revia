'use client';
import { use, useCallback, useEffect, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import Chat from '@/components/Chat';
import Handover from '@/components/Handover';
import { api, fmtTime, STATUS_LABEL, statusChip } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';

type Cand = { label: string; item: null | { code: string; category: string; colour: string | null; brand: string | null; point: string; foundAt: number; status: string }; total: number; decision: string; level: string; semantic: number | null; parts: Record<string, number> };
type View = {
  viewer: 'OWNER' | 'OPERATOR' | 'FINDER';
  report: { id: string; code: string; status: string; proofStatus: string; createdAt: number; isStolen: boolean; isDocument: boolean; fraudFlag?: boolean; category: string | null; colour: string | null; brand: string | null; distinctiveMarks: string[]; inputText?: string; transcript?: string; translationEn?: string; translationFr?: string; detectedLang: string | null; hasAudio: boolean; locationMode: string; transport: string | null; homeCity?: string; lostCity?: string; pin: { lat: number; lon: number; radiusKm: number } | null; route: string[]; routeGeometry: [number, number][]; timeFrom: number; timeTo: number; followUps: { key: string; question: string }[]; day: number; level: string; ownerHandle: string };
  candidates: Cand[]; logs: { id: number; kind: string; title: string; detail: string; internal: boolean; at: number }[];
  weights: Record<string, number>; thresholds: { strong: number; watch: number };
};
const MODE: Record<string, string> = { MY_CITY: 'In my city', OTHER_CITY: 'In another city', TRIP: 'During a trip', NOT_SURE: 'Not sure (pin)' };
const DEC: Record<string, string> = { PROOF: 'Prove it', WATCH: 'Watch', IGNORE: 'Ignore' };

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
  if (err) return <div className="notice red">{err}</div>;
  if (!v) return <div className="row mut"><span className="spin dk" /> Loading…</div>;
  const r = v.report, owner = v.viewer === 'OWNER', operator = v.viewer === 'OPERATOR';
  const searching = ['ACTIVE', 'WATCH', 'NEEDS_INFO'].includes(r.status);
  const verified = r.proofStatus === 'PASSED';

  const submitProof = async () => {
    setBusy('proof'); setVerdict(null);
    try { const g = await api(`/api/reports/${id}/proof`, { body: { answer } }); setVerdict(g); if (g.passed) toast('Ownership verified', 'Chat and handover are open.'); setAnswer(''); await load(); api(`/api/reports/${id}/proof`).then(setProof).catch(() => {}); }
    catch (e) { toast('Could not check', (e as Error).message, true); } finally { setBusy(''); }
  };

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="card row wrap" style={{ gap: 14 }}>
        <div className="grow"><div className="row wrap"><span className="ct" style={{ fontSize: 20 }}>{r.code}</span><span className={statusChip(r.status)}>{STATUS_LABEL[r.status] || r.status}</span>{r.isStolen && <span className="chip red">Stolen</span>}{r.isDocument && <span className="chip blue">Documents lane</span>}{operator && r.fraudFlag && <span className="chip red">Anti-fraud flag</span>}</div>
          <div className="small mut" style={{ marginTop: 4 }}>{[r.category ? r.category.replace('_', ' ') : 'item not identified yet', r.colour, r.brand].filter(Boolean).join(' · ')}{r.distinctiveMarks.length ? ` · ${r.distinctiveMarks.join(', ')}` : ''}</div></div>
        <div className="small" style={{ textAlign: 'right' }}><div className="b">Day {r.day} · {r.level === 'LOCAL' ? 'local search' : r.level === 'REGION' ? 'region' : 'all of Morocco'}</div><div className="mut">Lost between {fmtTime(r.timeFrom)} and {fmtTime(r.timeTo)}</div></div>
      </div>

      {r.status === 'DOCUMENT_ROUTED' && <div className="notice blue"><div><div className="h">Your document was found and routed to the authorities</div>Identity and bank documents are never shown or handed over through REVIA. Collect it through the official desk (police / DGSN or your bank) with proof of identity. No fee.</div></div>}
      {r.isStolen && owner && <div className="notice red small"><div><div className="h">Stolen, not lost</div>File a complaint with the police (or Gendarmerie). REVIA keeps watching at 0 MAD and flags the case for anti-fraud review.</div></div>}

      <div className="grid g12" style={{ alignItems: 'start' }}>
        <div className="col" style={{ gap: 18 }}>
          {/* follow-ups */}
          {owner && r.status === 'NEEDS_INFO' && <div className="card col" style={{ gap: 10 }}>
            <div className="ct">The agent needs a bit more</div>
            <div className="qa">{r.followUps.map(q => <div key={q.key} className="col" style={{ gap: 6 }}><div className="q">{q.question}</div><input className="inp" value={answers[q.key] || ''} onChange={e => setAnswers(a => ({ ...a, [q.key]: e.target.value }))} placeholder="Your answer (any language)" /></div>)}</div>
            <button className="btn" disabled={busy === 'ans' || !Object.values(answers).some(Boolean)} onClick={() => run('ans', `/api/reports/${id}/answers`, { answers }, 'Thanks, searching again')}>{busy === 'ans' ? <span className="spin" /> : 'Send answers'}</button>
          </div>}

          {/* prove it */}
          {owner && r.status === 'PROOF' && proof && <div className="card col" style={{ gap: 10, borderColor: 'var(--teal)' }}>
            <div className="row"><div className="ct">Prove it</div><span className="chip sand right">{proof.status === 'LOCKED' ? 'Locked' : `${proof.attemptsLeft} attempt${proof.attemptsLeft === 1 ? '' : 's'} left`}</span></div>
            <div className="small">A strong candidate is in custody. Nothing about it is shown until you prove it is yours.</div>
            {proof.prompts.map((p, i) => <div key={i} className="q small">{p}</div>)}
            {proof.status === 'PENDING' ? <><textarea className="inp" value={answer} onChange={e => setAnswer(e.target.value)} placeholder="e.g. There is a small Real Madrid sticker on the back of the case and my initials M.E. scratched inside the lid." />
              <button className="btn" disabled={busy === 'proof' || answer.trim().length < 8} onClick={submitProof}>{busy === 'proof' ? <><span className="spin" /> Checking…</> : 'Check my answer'}</button></>
              : <div className="notice red small">Too many failed attempts on this report. Visit a REVIA Point with proof of ownership.</div>}
            {verdict && <div className={`notice ${verdict.passed ? 'teal' : 'red'} small`}>{verdict.feedback}</div>}
          </div>}

          {verified && <Handover reportId={id} onChange={load} />}
          {verified && <Chat reportId={id} />}

          {/* what we understood */}
          <div className="card col" style={{ gap: 10 }}>
            <div className="ct">Report</div>
            <div className="kv small">
              <div className="k">Where</div><div className="v">{MODE[r.locationMode]}{r.lostCity ? ` · ${r.lostCity}` : ''}{r.locationMode === 'MY_CITY' && r.homeCity ? ` · ${r.homeCity}` : ''}{r.transport ? ` · ${r.transport.toLowerCase()}` : ''}</div>
              {r.route.length > 0 && <><div className="k">Route</div><div className="v">{r.route.join(' → ')}</div></>}
              {r.pin && <><div className="k">Pin</div><div className="v">{r.pin.lat.toFixed(4)}, {r.pin.lon.toFixed(4)} · {r.pin.radiusKm} km</div></>}
              {r.detectedLang && <><div className="k">Language</div><div className="v">{r.detectedLang}</div></>}
              {r.transcript && <><div className="k">Voice note</div><div className="v" style={{ fontWeight: 500 }}>“{r.transcript}”</div></>}
              {r.inputText && <><div className="k">Text</div><div className="v" style={{ fontWeight: 500 }}>“{r.inputText}”</div></>}
              {r.translationEn && <><div className="k">English</div><div className="v" style={{ fontWeight: 500 }}>{r.translationEn}</div></>}
              {r.translationFr && <><div className="k">Français</div><div className="v" style={{ fontWeight: 500 }}>{r.translationFr}</div></>}
            </div>
            {r.hasAudio && <audio controls src={`/api/reports/${id}/audio`} style={{ width: '100%' }} />}
            {ref && (r.routeGeometry.length > 0 || r.pin) && <LazyMap tileUrl={ref.tileUrl} height={260} lines={r.routeGeometry.length ? [{ coords: r.routeGeometry, weight: 5 }] : []} circles={r.pin ? [{ lat: r.pin.lat, lon: r.pin.lon, radiusKm: r.pin.radiusKm }] : []} points={r.pin ? [{ id: 'pin', lat: r.pin.lat, lon: r.pin.lon, color: '#E5484D', label: 'Your pin' }] : []} fit={r.routeGeometry.length ? r.routeGeometry : r.pin ? [[r.pin.lat, r.pin.lon]] : undefined} />}
          </div>
        </div>

        {/* agent console */}
        <div className="col" style={{ gap: 18 }}>
          {(owner || operator) && searching && <div className="card col" style={{ gap: 10 }}>
            <div className="ct">Widening</div>
            <div className="small mut">Day 1 searches the route or city, day 3 the region, day 7 all of Morocco. New items are checked automatically (Watch mode). For testing, move the clock forward:</div>
            <div className="row wrap"><button className="btn ghost sm" disabled={!!busy} onClick={() => run('w3', `/api/reports/${id}/widen`, { day: 3 }, 'Widened to the region')}>Simulate Day +3 widening</button><button className="btn ghost sm" disabled={!!busy} onClick={() => run('w7', `/api/reports/${id}/widen`, { day: 7 }, 'Widened to all of Morocco')}>Simulate Day +7 widening</button><button className="btn ghost sm" disabled={!!busy} onClick={() => run('re', `/api/reports/${id}/rerun`, {}, 'Agent re-run')}>Re-run now</button></div>
          </div>}
          {v.candidates.length > 0 && <div className="card col" style={{ gap: 10 }}>
            <div className="row"><div className="ct">Scored candidates</div><span className="tiny mut right">≥ {v.thresholds.strong} Prove it · ≥ {v.thresholds.watch} Watch</span></div>
            {v.candidates.map(c => <div key={c.label} className="col" style={{ gap: 4, borderBottom: '1px solid #EEF2F0', paddingBottom: 10 }}>
              <div className="row"><span className="b">{c.label}</span>{c.item && <span className="tiny mut">{[c.item.category, c.item.colour, c.item.brand].filter(Boolean).join(' · ')} · {c.item.point}</span>}<span className={`chip right ${c.decision === 'PROOF' ? '' : c.decision === 'WATCH' ? 'sand' : 'ghost'}`}>{c.total.toFixed(2)} · {DEC[c.decision]}</span></div>
              {Object.entries(c.parts).map(([k, val]) => <div key={k} className="scorebar"><span className="mut">{k} ×{v.weights[k]}</span><div className="bar"><i style={{ width: `${val * 100}%`, background: val >= .8 ? 'var(--teal)' : val >= .5 ? 'var(--sand)' : '#C9D3D1' }} /></div><span className="b">{val.toFixed(2)}</span></div>)}
              {c.semantic != null && <div className="tiny mut">semantic similarity {c.semantic.toFixed(2)} (blended)</div>}
            </div>)}
          </div>}
          <div className="card col" style={{ gap: 4 }}>
            <div className="row"><div className="ct">Agent console</div><span className="tiny mut right">{operator ? 'operator view (internal lines shown)' : 'live'}</span></div>
            <div className="log">{[...v.logs].reverse().map(l => <div key={l.id} className={`le ${l.kind === 'DECISION' ? 'decision' : ''}`}>
              <div className="ic" style={{ background: l.kind === 'WARN' ? 'var(--redbg)' : undefined, color: l.kind === 'DECISION' ? '#fff' : l.kind === 'WARN' ? '#A3262A' : 'var(--tealdk)', fontWeight: 800 }}>{l.kind === 'DECISION' ? '✓' : l.kind === 'WARN' ? '!' : 'i'}</div>
              <div className="grow"><div className="h">{l.title}{l.internal && <span className="chip ghost" style={{ marginLeft: 6, fontSize: 10 }}>internal</span>}</div>{l.detail && <div className="s">{l.detail}</div>}</div>
              <div className="tm">{new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div>
            </div>)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
