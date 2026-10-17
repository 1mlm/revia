'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';

const ROLES = [
  { id: 'MEMBER', t: 'Member', d: 'Report what you lost and log what you find. One account does both.' },
  { id: 'STAFF', t: 'Point staff', d: 'Intake desk at a REVIA Point. Needs the staff invite code.' },
  { id: 'VENUE', t: 'Venue partner', d: 'Manage your venue’s points and dashboard. Needs the staff invite code.' },
  { id: 'ADMIN', t: 'Admin', d: 'Disputes, flagged accounts, new points. Needs the admin invite code.' }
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
    <form onSubmit={submit} className="grid g2" style={{ alignItems: 'start' }}>
      <div className="card col" style={{ gap: 14 }}>
        <div className="field"><label>Full name (never shown to other users)</label><input className="inp" value={f.name} onChange={e => set('name', e.target.value)} required /></div>
        <div className="field"><label>Username</label><input className="inp" value={f.username} onChange={e => set('username', e.target.value)} required autoComplete="username" /></div>
        <div className="field"><label>Password (8+ characters)</label><input className="inp" type="password" value={f.password} onChange={e => set('password', e.target.value)} required autoComplete="new-password" /></div>
        <div className="field"><label>Home city (used for “My city” reports and transfer quotes)</label><select className="inp" value={f.homeCityId} onChange={e => set('homeCityId', e.target.value)}><option value="">Choose…</option>{ref?.cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      </div>
      <div className="card col" style={{ gap: 12 }}>
        <div className="lbl">Account type</div>
        <div className="seg">{ROLES.map(r => <button type="button" key={r.id} className={`opt ${f.role === r.id ? 'on' : ''}`} onClick={() => set('role', r.id)}><div className="t">{r.t}</div><div className="d">{r.d}</div></button>)}</div>
        {f.role !== 'MEMBER' && <div className="field"><label>Invite code</label><input className="inp" value={f.inviteCode} onChange={e => set('inviteCode', e.target.value)} required /></div>}
        {f.role === 'STAFF' && <div className="field"><label>Your REVIA Point</label><select className="inp" value={f.pointId} onChange={e => set('pointId', e.target.value)} required><option value="">Choose…</option>{ref?.points.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
        {f.role === 'VENUE' && <div className="field"><label>Venue / organisation</label><input className="inp" value={f.venueName} onChange={e => set('venueName', e.target.value)} placeholder="e.g. ONCF, Al Akhawayn University" required /></div>}
        {err && <div className="notice red small">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? <span className="spin" /> : 'Create account'}</button>
        <div className="small mut">Already registered? <Link href="/login" className="b" style={{ color: 'var(--teal)' }}>Sign in</Link> · By continuing you accept the <Link href="/legal" className="b">rules</Link>.</div>
      </div>
    </form>
  );
}
