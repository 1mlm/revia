'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/components/api';
import { useApp } from '@/components/Shell';

function Login() {
  const [u, setU] = useState(''), [p, setP] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const { refresh } = useApp(); const router = useRouter(); const next = useSearchParams().get('next') || '/';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/auth/login', { body: { username: u, password: p } }); await refresh(); router.push(next); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="card col" style={{ maxWidth: 420, gap: 14 }}>
      <div className="field"><label>Username</label><input className="inp" autoComplete="username" value={u} onChange={e => setU(e.target.value)} required /></div>
      <div className="field"><label>Password</label><input className="inp" type="password" autoComplete="current-password" value={p} onChange={e => setP(e.target.value)} required /></div>
      {err && <div className="notice red small">{err}</div>}
      <button className="btn" disabled={busy}>{busy ? <span className="spin" /> : 'Sign in'}</button>
      <div className="small mut">No account? <Link href="/register" className="b" style={{ color: 'var(--teal)' }}>Create one</Link></div>
    </form>
  );
}
export default function Page() { return <Suspense><Login /></Suspense>; }
