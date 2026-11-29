'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import { useReference } from '@/components/useReference';
import { useApp } from '@/components/Shell';
import { Emoji, Mascot, Notice, Panel, TONE_CLASS, type Tone } from '@/components/ui';
import { getDistanceKm } from '@/components/distance';
import { Button } from '@/shadcn/ui/button';
import { cn } from '@/shadcn/utils';

const ACTIONS: { href: string; emoji: string; tone: Tone; title: string; detail: string }[] = [
  { href: '/lost', emoji: 'search', tone: 'coral', title: 'I lost something', detail: 'Voice note or text, your route, the time. The agent keeps searching for you.' },
  { href: '/found', emoji: 'camera', tone: 'teal', title: 'I found something', detail: 'Photo, nearest open REVIA Point, two private details sealed for the owner.' },
];
const STEPS = [
  { emoji: 'camera', title: 'Found', detail: 'sealed at a REVIA Point' },
  { emoji: 'robot', title: 'Matched', detail: 'privately, by the agent' },
  { emoji: 'key', title: 'Proved', detail: 'only the owner knows' },
  { emoji: 'party', title: 'Returned', detail: 'by a real person' },
];

export default function Home() {
  const ref = useReference();
  const { me, toast } = useApp();
  const [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const home = me?.homeCityId ? ref?.cities.find(c => c.id === me.homeCityId) : undefined;
  const origin = here || home || null;
  const pts = useMemo(() => (ref?.points || []).map(p => ({ ...p, d: origin ? getDistanceKm(origin, p) : null })).sort((a, b) => (a.d ?? 0) - (b.d ?? 0)), [ref, origin]);
  const locate = () => navigator.geolocation?.getCurrentPosition(p => setHere({ lat: p.coords.latitude, lon: p.coords.longitude }), () => toast('Location unavailable', 'Allow location access or set your home city in Profile.', true), { enableHighAccuracy: false, timeout: 8000 });
  const selected = pts.find(p => p.id === sel);
  const mapPoints = pts.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, color: p.openNow ? '#0F766E' : '#9AA6A4', radius: sel === p.id ? 12 : 9, label: `${p.name} · ${p.openNow ? 'open now' : 'closed'}`, onClick: () => setSel(p.id) }));
  const myPoint = here ? [{ id: 'me', lat: here.lat, lon: here.lon, color: '#2F6FEB', radius: 7, label: 'You' }] : [];
  const railLines = ref?.rail.map(r => ({ coords: r.coords, color: r.line === 'Al Boraq' ? '#F59E0B' : '#94A3A0', weight: r.line === 'Al Boraq' ? 4 : 2.5, opacity: 0.8 }));

  return (
    <>
      {!me && (
        <section className="flex flex-col items-center gap-4 rounded-4xl bg-teal-50 p-6 text-center md:flex-row md:text-left dark:bg-teal-950/50">
          <Mascot size={120} className="animate-in zoom-in-50 duration-500" />
          <div className="flex-1">
            <h2 className="text-3xl font-bold text-balance md:text-4xl">What&apos;s lost in Morocco finds its way home.</h2>
            <p className="mt-2 text-muted-foreground">Report a loss by voice in Darija, French, Arabic or English. Finders drop items at a REVIA Point.</p>
          </div>
          <div className="flex w-full gap-2 md:w-auto md:flex-col">
            <Button asChild className="h-11 flex-1 rounded-full px-6 text-base"><Link href="/register">Create an account</Link></Button>
            <Button asChild variant="outline" className="h-11 flex-1 rounded-full bg-card px-6 text-base"><Link href="/login">Sign in</Link></Button>
          </div>
        </section>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {ACTIONS.map(action => (
          <Link key={action.href} href={action.href} className={cn('wiggle-on-hover flex items-center gap-4 rounded-3xl p-5 transition hover:-translate-y-0.5 active:scale-[0.98]', TONE_CLASS[action.tone])}>
            <Emoji name={action.emoji} size={56} />
            <span>
              <span className="block text-xl font-bold">{action.title}</span>
              <span className="block text-sm opacity-80">{action.detail}</span>
            </span>
          </Link>
        ))}
      </div>
      <ol className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {STEPS.map(step => (
          <li key={step.title} className="flex items-center gap-3 rounded-2xl border bg-card p-3">
            <Emoji name={step.emoji} size={32} />
            <span className="text-sm">
              <span className="block font-semibold">{step.title}</span>
              <span className="block text-muted-foreground">{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel className="p-3 md:p-3">
          {ref && <LazyMap tileUrl={ref.tileUrl} height={440} lines={railLines} points={[...mapPoints, ...myPoint]} fit={here ? [[here.lat, here.lon], ...pts.slice(0, 2).map(p => [p.lat, p.lon] as [number, number])] : undefined} />}
          <div className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-muted-foreground">
            <span>🟢 Open REVIA Point</span>
            <span>⚪ Closed now</span>
            <span>🟠 Al Boraq</span>
            <span className="ml-auto">Found items are never shown on any map.</span>
          </div>
        </Panel>
        <Panel title="Nearest points" emoji="pin" action={<Button variant="outline" size="sm" onClick={locate}>Use my location</Button>}>
          {!origin && <p className="text-sm text-muted-foreground">Use your location or set your home city in Profile to sort by distance.</p>}
          {selected && (
            <Notice title={selected.name}>
              {selected.type} · {selected.hours} · {selected.openNow ? 'Open now' : 'Closed now'}{selected.d != null ? ` · ${selected.d.toFixed(1)} km` : ''}
              <div className="mt-1 text-xs">Drop-off: bring the item to the desk and quote the item code you get in the app.</div>
            </Notice>
          )}
          <ul className="flex flex-col divide-y">
            {pts.map(p => (
              <li key={p.id}>
                <button className="flex w-full items-center gap-3 py-2 text-left" onClick={() => setSel(p.id)}>
                  <span className={cn('size-3 shrink-0 rounded-full', p.openNow ? 'bg-primary' : 'bg-muted-foreground/40')} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{p.name}</span>
                    <span className="block text-xs text-muted-foreground">{p.hours}{p.venueName ? ` · ${p.venueName}` : ''}</span>
                  </span>
                  <span className="text-xs font-semibold">{p.d != null ? `${p.d < 10 ? p.d.toFixed(1) : Math.round(p.d)} km` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
