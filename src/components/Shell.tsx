'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

export type Me = { id: string; username: string; name: string; role: 'MEMBER' | 'STAFF' | 'VENUE' | 'ADMIN'; pointId: string | null; venueName: string | null; homeCityId: string | null; karma: number; flagged: boolean };
type Toast = { id: number; title: string; body?: string; err?: boolean };
type Ctx = { me: Me | null; demo: boolean; ai: { configured: boolean; provider: string | null }; loading: boolean; refresh: () => Promise<void>; toast: (title: string, body?: string, err?: boolean) => void };
const C = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(C);

const NAV: { href: string; label: string; roles?: Me['role'][]; icon: string }[] = [
  { href: '/', label: 'Map', icon: '◎' },
  { href: '/lost', label: 'I lost something', icon: '?' },
  { href: '/found', label: 'I found something', icon: '+' },
  { href: '/reports', label: 'My reports', icon: '≡' },
  { href: '/items', label: 'Items I found', icon: '□' },
  { href: '/desk', label: 'Point desk', icon: '▣', roles: ['STAFF', 'ADMIN'] },
  { href: '/venue', label: 'Venue dashboard', icon: '▤', roles: ['VENUE', 'STAFF', 'ADMIN'] },
  { href: '/admin', label: 'Admin', icon: '⚙', roles: ['ADMIN'] },
  { href: '/profile', label: 'Profile', icon: '☺' },
  { href: '/legal', label: 'Privacy & rules', icon: '§' },
  { href: '/status', label: 'Status', icon: '♥' }
];
const TITLES: [RegExp, string][] = [[/^\/$/, 'REVIA Points near you'], [/^\/lost/, 'Trace: report a lost item'], [/^\/found/, 'Snap & Seal: log a found item'], [/^\/reports\/.+/, 'Report'], [/^\/reports/, 'My reports'], [/^\/items/, 'Items I found'], [/^\/desk/, 'Point desk'], [/^\/venue/, 'Venue dashboard'], [/^\/admin/, 'Admin'], [/^\/profile/, 'Profile'], [/^\/legal/, 'Privacy, legal & house rules'], [/^\/status/, 'Status: 2 KPIs'], [/^\/login/, 'Sign in'], [/^\/register/, 'Create an account']];
const PUBLIC = ['/', '/login', '/register', '/legal', '/status'];

export default function Shell({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ai, setAi] = useState({ configured: true, provider: null as string | null });
  const [loading, setLoading] = useState(true), [demo, setDemo] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const path = usePathname(), router = useRouter();
  const refresh = useCallback(async () => {
    try { const r = await api('/api/auth/me'); setMe(r.user); setAi(r.ai); setDemo(!!r.demo); } catch { setMe(null); } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { if (!loading && !me && !PUBLIC.includes(path)) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [loading, me, path, router]);
  const toast = useCallback((title: string, body?: string, err?: boolean) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t.slice(-1), { id, title, body, err }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 5000);
  }, []);
  const logout = async () => { await api('/api/auth/logout', { method: 'POST' }); setMe(null); router.push('/login'); };
  const title = TITLES.find(([re]) => re.test(path))?.[1] ?? 'REVIA';
  const nav = NAV.filter(n => (!n.roles || (me && n.roles.includes(me.role))) && (me || PUBLIC.includes(n.href)));

  return (
    <C.Provider value={{ me, demo, ai, loading, refresh, toast }}>
      <div className="app">
        <nav className="side">
          <div className="brand"><i />REVIA</div>
          {nav.map(n => <Link key={n.href} href={n.href} className={`ni ${(n.href === '/' ? path === '/' : path.startsWith(n.href)) ? 'on' : ''}`}><span style={{ width: 18, textAlign: 'center', fontWeight: 800 }}>{n.icon}</span>{n.label}</Link>)}
          {!me && <><div className="sep" /><Link href="/login" className={`ni ${path === '/login' ? 'on' : ''}`}><span style={{ width: 18 }}>→</span>Sign in</Link><Link href="/register" className={`ni ${path === '/register' ? 'on' : ''}`}><span style={{ width: 18 }}>+</span>Create account</Link></>}
          {me && <div className="who"><div className="b" style={{ color: '#fff' }}>{me.name}</div><div className="tiny">{me.role === 'MEMBER' ? 'Member' : me.role === 'STAFF' ? 'Point staff' : me.role === 'VENUE' ? `Venue · ${me.venueName}` : 'Admin'} · Karma {me.karma}</div><button className="tiny" style={{ color: '#7FD8C9', marginTop: 6, fontWeight: 700 }} onClick={logout}>Sign out</button></div>}
        </nav>
        <div className="main">
          <header className="top"><div className="ttl">{title}</div><div className="right row">{me?.flagged && <span className="chip red">Account under review</span>}</div></header>
          {demo && <div className="aibar" style={{ background: 'var(--bluebg)', color: '#1D4ED8', borderColor: '#D3E1FD' }}>Demo version: use test items and test voice notes only. Do not upload real ID cards or other people’s belongings, because this demo uses a free AI tier whose inputs the provider may review.</div>}
          {me && !ai.configured && <div className="aibar">AI is not configured on this server. Add GEMINI_API_KEY (free tier) or OPENAI_API_KEY and restart. Photo analysis, voice notes and Prove it need it; manual intake and manual loss reports still work.</div>}
          <main className="view">{loading && !PUBLIC.includes(path) ? <div className="row mut"><span className="spin dk" /> Loading…</div> : children}</main>
        </div>
      </div>
      <div className="toasts">{toasts.map(t => <div key={t.id} className={`toast ${t.err ? 'err' : ''}`}><div className="h" style={{ color: t.err ? '#A3262A' : undefined }}>{t.title}</div>{t.body && <div className="s">{t.body}</div>}</div>)}</div>
    </C.Provider>
  );
}
