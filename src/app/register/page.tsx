'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';
import { Choice, CONTROL_CLASS, Field, Notice, Panel, Select, Spinner } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

const ROLES = [
  { id: 'MEMBER', emoji: 'wave', title: 'Member', detail: 'Report what you lost and log what you find. One account does both.' },
  { id: 'STAFF', emoji: 'handshake', title: 'Point staff', detail: 'Intake desk at a REVIA Point. Needs the staff invite code.' },
  { id: 'VENUE', emoji: 'chart', title: 'Venue partner', detail: 'Manage your venue’s points and dashboard. Needs the staff invite code.' },
  { id: 'ADMIN', emoji: 'crown', title: 'Admin', detail: 'Disputes, flagged accounts, new points. Needs the admin invite code.' },
];

export default function Register() {
  const ref = useReference(); const { refresh } = useApp(); const router = useRouter();
  const [f, setF] = useState({ username: '', name: '', password: '', role: 'MEMBER', inviteCode: '', pointId: '', venueName: '', homeCityId: '' });
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setF(x => ({ ...x, [k]: v }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api('/api/auth/register', { body: { ...f, pointId: f.pointId || undefined, homeCityId: f.homeCityId || undefined, venueName: f.venueName || undefined, inviteCode: f.inviteCode || undefined } }); await refresh(); router.push(f.role === 'STAFF' ? '/desk' : f.role === 'VENUE' ? '/venue' : '/'); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="About you" emoji="sprout">
        <Field label="Full name (never shown to other users)"><input className={CONTROL_CLASS} value={f.name} onChange={e => set('name', e.target.value)} required /></Field>
        <Field label="Username"><input className={CONTROL_CLASS} value={f.username} onChange={e => set('username', e.target.value)} required autoComplete="username" /></Field>
        <Field label="Password (8+ characters)"><input className={CONTROL_CLASS} type="password" value={f.password} onChange={e => set('password', e.target.value)} required autoComplete="new-password" /></Field>
        <Field label="Home city (used for “My city” reports and transfer quotes)"><Select value={f.homeCityId} onChange={e => set('homeCityId', e.target.value)}><option value="">Choose…</option>{ref?.cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      </Panel>
      <Panel title="Account type" emoji="sparkles">
        {ROLES.map(r => <Choice key={r.id} selected={f.role === r.id} emoji={r.emoji} title={r.title} detail={r.detail} onClick={() => set('role', r.id)} />)}
        {f.role !== 'MEMBER' && <Field label="Invite code"><input className={CONTROL_CLASS} value={f.inviteCode} onChange={e => set('inviteCode', e.target.value)} required /></Field>}
        {f.role === 'STAFF' && <Field label="Your REVIA Point"><Select value={f.pointId} onChange={e => set('pointId', e.target.value)} required><option value="">Choose…</option>{ref?.points.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>}
        {f.role === 'VENUE' && <Field label="Venue / organisation"><input className={CONTROL_CLASS} value={f.venueName} onChange={e => set('venueName', e.target.value)} placeholder="e.g. ONCF, Al Akhawayn University" required /></Field>}
        {err && <Notice tone="red">{err}</Notice>}
        <Button type="submit" className="h-11 rounded-full text-base" disabled={busy}>{busy ? <Spinner /> : 'Create account'}</Button>
        <p className="text-sm text-muted-foreground">Already registered? <Link href="/login" className="font-semibold text-primary">Sign in</Link> · By continuing you accept the <Link href="/legal" className="font-semibold text-primary">rules</Link>.</p>
      </Panel>
    </form>
  );
}
