'use client';
import { useEffect, useRef, useState } from 'react';
import { api, fmtTime } from '@/components/api';
import { CONTROL_CLASS, Notice, Panel, Pill, Spinner } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';
import { cn } from '@/shadcn/utils';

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
    <Panel title="Chat" icon="chat" action={<Pill tone="blue">You are {d.me}</Pill>}>
      <div className="flex h-72 flex-col gap-2 overflow-auto rounded-2xl bg-muted/50 p-3" ref={box}>
        {!d.messages.length && <p className="m-auto text-center text-xs text-muted-foreground">Say hello and agree on the handover. Phone numbers, emails, addresses, sealed details and payments outside REVIA are blocked.</p>}
        {d.messages.map(m => (
          <div key={m.id} className={cn('max-w-[80%] rounded-2xl px-3 py-2 text-sm', m.mine ? 'self-end rounded-br-sm bg-primary text-primary-foreground' : 'self-start rounded-bl-sm bg-card', m.blocked && 'bg-danger-soft text-danger-ink')}>
            <div className="text-xs font-semibold opacity-75">{m.mine ? 'You' : m.from} · {fmtTime(m.at)}</div>
            <div>{m.text}</div>
            {m.blocked && <div className="mt-1 text-xs font-semibold">Not delivered: {m.reason}</div>}
            {!m.blocked && <div className="mt-1 flex gap-2 text-xs opacity-80">{LANGS.map(([k, l]) => <button key={k} className="font-semibold underline" onClick={() => translate(m, k)}>{l}</button>)}</div>}
            {tr[m.id] && <div className="mt-1 text-xs opacity-90">{tr[m.id]}</div>}
          </div>))}
      </div>
      {note && <Notice tone="red" title="Message blocked">{note}</Notice>}
      {d.open ? <div className="flex gap-2"><input className={CONTROL_CLASS} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Write a message…" maxLength={1000} /><Button className="h-10" onClick={send} disabled={busy}>{busy ? <Spinner /> : 'Send'}</Button></div> : <Notice>The item was returned. This chat is closed.</Notice>}
    </Panel>
  );
}
