'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/components/api';
import { useApp } from '@/components/Shell';
import { CONTROL_CLASS, Field, Logo, Notice, Spinner } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';
import { DemoAccounts } from './DemoAccounts';

function Login() {
  const [u, setU] = useState(''), [p, setP] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const { refresh } = useApp(); const router = useRouter(); const next = useSearchParams().get('next') || '/';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/auth/login', { body: { username: u, password: p } }); await refresh(); router.push(next); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
    <DemoAccounts {...{ next }} />
    <form onSubmit={submit} className="mx-auto flex w-full max-w-sm flex-col gap-4 rounded-4xl border bg-card p-6">
      <Logo className="mx-auto" />
      <h2 className="text-center text-xl font-bold">Welcome back!</h2>
      <Field label="Username"><input className={CONTROL_CLASS} autoComplete="username" value={u} onChange={e => setU(e.target.value)} required /></Field>
      <Field label="Password"><input className={CONTROL_CLASS} type="password" autoComplete="current-password" value={p} onChange={e => setP(e.target.value)} required /></Field>
      {err && <Notice tone="red">{err}</Notice>}
      <Button type="submit" className="h-11 text-base" disabled={busy}>{busy ? <Spinner /> : 'Sign in'}</Button>
      <p className="text-center text-sm text-muted-foreground">No account? <Link href="/register" className="font-semibold text-primary">Create one</Link></p>
    </form>
    </>
  );
}
export default function Page() { return <Suspense><Login /></Suspense>; }
