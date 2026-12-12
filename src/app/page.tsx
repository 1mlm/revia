'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import { useReference } from '@/components/useReference';
import { useApp } from '@/components/Shell';
import { getDistanceKm } from '@/components/distance';
import { api, STATUS_LABEL, statusToTone } from '@/components/api';
import { Icon, type IconName } from '@/components/Icon';
import { Notice, Panel, Pill } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';
import { cn } from '@/shadcn/utils';

const ACTIONS: { href: string; icon: IconName; title: string; detail: string }[] = [
  { href: '/lost', icon: 'search', title: 'I lost something', detail: 'Voice note or text. The agent keeps searching.' },
  { href: '/found', icon: 'camera', title: 'I found something', detail: 'One photo. Private details get sealed for the owner.' },
];
const ACTIVITY_LIMIT = 3;

type Report = { id: string; code: string; status: string; categoryLabel: string };

function MyActivity() {
  const [reports, setReports] = useState<Report[] | null>(null);
  useEffect(() => { api('/api/reports').then(r => setReports(r.reports)).catch(() => setReports([])); }, []);
  if (!reports?.length) return null;
  const latest = reports.slice(0, ACTIVITY_LIMIT);
  return (
    <Panel title="Your reports" icon="clipboard" action={<Button asChild variant="link" className="h-auto p-0"><Link href="/reports">See all</Link></Button>}>
      <ul className="flex flex-col divide-y">
        {latest.map(report => (
          <li key={report.id}>
            <Link href={`/reports/${report.id}`} className="flex items-center gap-3 py-2 hover:underline">
              <span className="min-w-0 flex-1 truncate text-sm"><b>{report.code}</b> · {report.categoryLabel}</span>
              <Pill tone={statusToTone(report.status)}>{STATUS_LABEL[report.status] || report.status}</Pill>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export default function Home() {
  const ref = useReference();
  const { me, demo, toast } = useApp();
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const home = me?.homeCityId ? ref?.cities.find(c => c.id === me.homeCityId) : undefined;
  const origin = here || home || null;
  const pts = useMemo(() => (ref?.points || []).map(p => ({ ...p, d: origin ? getDistanceKm(origin, p) : null })).sort((a, b) => (a.d ?? 0) - (b.d ?? 0)), [ref, origin]);
  const locate = () => navigator.geolocation?.getCurrentPosition(p => setHere({ lat: p.coords.latitude, lon: p.coords.longitude }), () => toast('Location unavailable', 'Allow location access or set your home city in Profile.', true), { enableHighAccuracy: false, timeout: 8000 });
  const selected = pts.find(p => p.id === sel);
  const mapPoints = pts.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, color: p.openNow ? '#0F766E' : '#9AA6A4', radius: sel === p.id ? 12 : 8, label: `${p.name} · ${p.openNow ? 'open now' : 'closed'}`, onClick: () => setSel(p.id) }));
  const myPoint = here ? [{ id: 'me', lat: here.lat, lon: here.lon, color: '#2F6FEB', radius: 7, label: 'You' }] : [];
  const railLines = ref?.rail.map(r => ({ coords: r.coords, color: r.line === 'Al Boraq' ? '#D9A441' : '#94A3A0', weight: r.line === 'Al Boraq' ? 4 : 2.5, opacity: 0.8 }));

  return (
    <>
      {!me && (
        <section className="flex flex-col gap-4 rounded-2xl bg-ink p-5 text-white md:flex-row md:items-center">
          <div className="flex-1">
            <h2 className="text-2xl font-bold text-balance">What&apos;s lost in Morocco finds its way home.</h2>
            <p className="mt-1 text-sm text-white/70">Finders drop items at a REVIA Point. An agent matches them privately, the owner proves it, a person hands it back.</p>
            {demo && <Link href="/login" className="mt-2 inline-block text-sm font-semibold text-teal-bright underline">Try the demo: one tap, no sign-up →</Link>}
          </div>
          <div className="flex gap-2">
            <Button asChild className="h-10 flex-1 bg-teal-bright px-4 text-ink hover:bg-teal-bright/85"><Link href="/register">Create an account</Link></Button>
            <Button asChild variant="outline" className="h-10 flex-1 border-white/20 bg-transparent px-4 text-white hover:bg-white/10 hover:text-white"><Link href="/login">Sign in</Link></Button>
          </div>
        </section>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {ACTIONS.map(action => (
          <Link key={action.href} href={action.href} className="group flex items-center gap-3 rounded-2xl border bg-card p-4 transition hover:border-primary active:scale-[0.99]">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-mint text-mint-ink transition group-hover:bg-primary group-hover:text-primary-foreground"><Icon name={action.icon} size={22} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{action.title}</span>
              <span className="block text-sm text-muted-foreground">{action.detail}</span>
            </span>
            <span aria-hidden className="text-muted-foreground transition group-hover:translate-x-1">→</span>
          </Link>
        ))}
      </div>
      {me && <MyActivity />}
      <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="REVIA Points" icon="map" action={<Button variant="outline" size="sm" onClick={locate}>Use my location</Button>}>
          {ref && <LazyMap tileUrl={ref.tileUrl} height={420} lines={railLines} points={[...mapPoints, ...myPoint]} fit={here ? [[here.lat, here.lon], ...pts.slice(0, 2).map(p => [p.lat, p.lon] as [number, number])] : undefined} />}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-primary" />Open</span>
            <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-muted-foreground/40" />Closed now</span>
            <span className="flex items-center gap-1.5"><i className="h-1 w-4 rounded-full bg-sand" />Al Boraq</span>
            <span className="ml-auto">Found items are never shown on any map.</span>
          </div>
        </Panel>
        <Panel title="Nearest points" icon="pin">
          {!origin && <p className="text-xs text-muted-foreground">Use your location or set your home city in Profile to sort by distance.</p>}
          {selected && (
            <Notice title={selected.name}>
              {selected.type} · {selected.hours} · {selected.openNow ? 'Open now' : 'Closed now'}{selected.d != null ? ` · ${selected.d.toFixed(1)} km` : ''}
              <div className="mt-1 text-xs">Drop-off: bring the item to the desk and quote the item code you get in the app.</div>
            </Notice>
          )}
          <ul className="flex flex-col divide-y">
            {pts.map(p => (
              <li key={p.id}>
                <button className={cn('flex w-full items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-muted', sel === p.id && 'bg-mint')} onClick={() => setSel(p.id)}>
                  <span className={cn('size-2.5 shrink-0 rounded-full', p.openNow ? 'bg-primary' : 'bg-muted-foreground/40')} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{p.hours}{p.venueName ? ` · ${p.venueName}` : ''}</span>
                  </span>
                  <span className="text-xs font-semibold tabular-nums">{p.d != null ? `${p.d < 10 ? p.d.toFixed(1) : Math.round(p.d)} km` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
