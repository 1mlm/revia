'use client';
import { useEffect, useRef, useState } from 'react';
import { api, fmtTime } from './api';

type Msg = { id: number; from: string; mine: boolean; text: string; blocked: boolean; reason: string | null; at: number };
const LANGS = [['darija', 'Darija'], ['french', 'FR'], ['arabic', 'عربي'], ['english', 'EN']] as const;
/** Masked, moderated chat. Opens only after Prove it passed; closes when the item is returned. */
export default function Chat({ reportId }: { reportId: string }) {
  const [d, setD] = useState<{ me: string; open: boolean; messages: Msg[] } | null>(null);
  const [text, setText] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState('');
  const [tr, setTr] = useState<Record<number, string>>({});
  const box = useRef<HTMLDivElement>(null);
  const load = async () => { try { setD(await api(`/api/reports/${reportId}/messages`)); } catch { /* not open */ } };
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [reportId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.scrollTo({ top: 1e9 }); }, [d?.messages.length]);
  const send = async () => {
    if (!text.trim()) return; setBusy(true); setNote('');
    try { await api(`/api/reports/${reportId}/messages`, { body: { text } }); setText(''); }
    catch (e) { setNote((e as Error).message); setText(''); } finally { setBusy(false); load(); }
  };
  const translate = async (m: Msg, target: string) => {
    setTr(t => ({ ...t, [m.id]: '…' }));
    try { const r = await api(`/api/reports/${reportId}/translate`, { body: { messageId: m.id, target } }); setTr(t => ({ ...t, [m.id]: r.translation })); }
    catch (e) { setTr(t => ({ ...t, [m.id]: (e as Error).message })); }
  };
  if (!d) return null;
  return (
    <div className="card col" style={{ gap: 10 }}>
      <div className="row"><div className="ct">Chat</div><span className="chip ghost right">You are {d.me}</span></div>
      <div className="chatbox" ref={box}>
        {!d.messages.length && <div className="tiny mut" style={{ margin: 'auto' }}>Say hello and agree on the handover. Phone numbers, emails, addresses, sealed details and payments outside REVIA are blocked.</div>}
        {d.messages.map(m => (
          <div key={m.id} className={`msg ${m.mine ? 'me' : 'them'} ${m.blocked ? 'blocked' : ''}`}>
            <div className="who">{m.mine ? 'You' : m.from} · {fmtTime(m.at)}</div>
            <div>{m.text}</div>
            {m.blocked && <div className="tiny" style={{ marginTop: 4, fontStyle: 'normal', fontWeight: 700 }}>Not delivered: {m.reason}</div>}
            {!m.blocked && <div className="row tiny" style={{ gap: 6, marginTop: 4, opacity: .85 }}>{LANGS.map(([k, l]) => <button key={k} onClick={() => translate(m, k)} style={{ fontWeight: 700, textDecoration: 'underline' }}>{l}</button>)}</div>}
            {tr[m.id] && <div className="tiny" style={{ marginTop: 4, fontStyle: 'italic' }}>{tr[m.id]}</div>}
          </div>))}
      </div>
      {note && <div className="notice red small"><div><div className="h">Message blocked</div>{note}</div></div>}
      {d.open ? <div className="row"><input className="inp" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Write a message…" maxLength={1000} /><button className="btn" onClick={send} disabled={busy}>{busy ? <span className="spin" /> : 'Send'}</button></div> : <div className="notice teal small">The item was returned. This chat is closed.</div>}
    </div>
  );
}
