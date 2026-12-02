'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/api';
import { useApp } from '@/components/Shell';
import { Choice, Notice, Panel, Spinner } from '@/components/ui';
import accounts from '../../../data/demo/accounts.json';

/** Demo deployments only: pick a role and you are in. */
export function DemoAccounts({ next }: { next: string }) {
  const { demo, refresh } = useApp(); const router = useRouter();
  const [busy, setBusy] = useState(''), [err, setErr] = useState('');
  if (!demo) return null;
  const enter = async (username: string) => {
    setBusy(username); setErr('');
    try { await api('/api/demo/login', { body: { username } }); await refresh(); router.push(next); }
    catch (e) { setErr((e as Error).message); setBusy(''); }
  };
  return (
    <Panel title="Try a demo account" icon="ai" className="mx-auto w-full max-w-sm">
      <p className="text-sm text-muted-foreground">One tap, no password. The data is made up and already filled in.</p>
      {accounts.map(a => <Choice key={a.username} selected={busy === a.username} disabled={!!busy} title={`${a.label} · ${a.name}`} detail={a.detail} right={busy === a.username ? <Spinner /> : <span aria-hidden>→</span>} onClick={() => enter(a.username)} />)}
      {err && <Notice tone="red">{err}</Notice>}
    </Panel>
  );
}
