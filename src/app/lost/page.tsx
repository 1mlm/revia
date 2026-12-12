'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import LazyMap from '@/components/LazyMap';
import Recorder from '@/components/Recorder';
import PlaceSearch from '@/components/PlaceSearch';
import { api, ApiError } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';
import { Check, Choice, CONTROL_CLASS, Field, Notice, Panel, Select, Spinner } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';
import { Textarea } from '@/shadcn/ui/textarea';

const MODES = [
  { id: 'MY_CITY', t: 'In my city', d: 'Somewhere in your home city' },
  { id: 'OTHER_CITY', t: 'In another city', d: 'A city you visited' },
  { id: 'TRIP', t: 'During a trip', d: 'Train / Al Boraq, bus, taxi or walking' },
  { id: 'NOT_SURE', t: 'Not sure', d: 'Drop a pin, the search widens over time' }
] as const;
const TRANSPORT = [{ id: 'TRAIN', t: 'Train / Al Boraq' }, { id: 'BUS', t: 'Bus / CTM' }, { id: 'TAXI', t: 'Grand taxi / car' }, { id: 'WALKING', t: 'Walking' }] as const;
const ago = (h: number) => h === 0 ? 'now' : h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ${h % 24 ? `${h % 24} h ` : ''}ago`;

/** Workflow 2 · Trace */
export default function Lost() {
  const { me, ai, toast } = useApp(); const ref = useReference(); const router = useRouter();
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>('MY_CITY');
  const [transport, setTransport] = useState<(typeof TRANSPORT)[number]['id']>('TRAIN');
  const [origin, setOrigin] = useState(''), [dest, setDest] = useState(''), [city, setCity] = useState('');
  const [pin, setPin] = useState<{ lat: number; lon: number } | null>(null), [radius, setRadius] = useState(10);
  const [fromH, setFromH] = useState(12), [toH, setToH] = useState(0);
  const [audio, setAudio] = useState<Blob | null>(null), [text, setText] = useState('');
  const [stolen, setStolen] = useState(false), [category, setCategory] = useState('');
  const [manual, setManual] = useState(false), [colour, setColour] = useState(''), [brand, setBrand] = useState('');
  const noAi = !ai.configured || manual;
  const [route, setRoute] = useState<{ geometry: [number, number][]; note: string } | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const home = ref?.cities.find(c => c.id === me?.homeCityId);
  const train = mode === 'TRIP' && transport === 'TRAIN';

  // live route preview (ONCF network or OSRM road)
  useEffect(() => {
    setRoute(null);
    if (mode !== 'TRIP' || !origin || !dest || origin === dest || !ref) return;
    const ctl = { live: true };
    (async () => {
      try {
        if (train) { const r = await api(`/api/geo/rail?from=${origin}&to=${dest}`); if (ctl.live) setRoute({ geometry: r.geometry, note: `${r.names.join(' → ')} · ${r.km} km · ${r.lines.join(' + ')}` }); }
        else { const a = ref.cities.find(c => c.id === origin)!, b = ref.cities.find(c => c.id === dest)!; const r = await api(`/api/geo/road?from=${a.lat},${a.lon}&to=${b.lat},${b.lon}&profile=${transport === 'WALKING' ? 'foot' : 'driving'}`); if (ctl.live) setRoute({ geometry: r.geometry, note: `${a.name} → ${b.name} · ${r.km} km${r.source === 'straight-line' ? ' (approximate)' : ' by road'}` }); }
      } catch (e) { if (ctl.live) setRoute({ geometry: [], note: (e as Error).message }); }
    })();
    return () => { ctl.live = false; };
  }, [mode, origin, dest, train, transport, ref]);
  useEffect(() => { setOrigin(''); setDest(''); }, [train]);

  const mapCenter = mode === 'OTHER_CITY' && city ? ref?.cities.find(c => c.id === city) : mode === 'MY_CITY' ? home : undefined;
  const fit = useMemo<[number, number][] | undefined>(() => route?.geometry.length ? route.geometry : pin ? [[pin.lat, pin.lon]] : mapCenter ? [[mapCenter.lat, mapCenter.lon]] : undefined, [route, pin, mapCenter]);

  const submit = async () => {
    setErr('');
    if (!audio && !text.trim() && !category) return setErr('Describe what you lost: record a voice note or type a few words.');
    if (noAi && !category) return setErr('Choose the category of the item (the AI is not available to detect it).');
    if (mode === 'MY_CITY' && !home && !pin) return setErr('Set your home city in Profile, or drop a pin on the map.');
    if (mode === 'OTHER_CITY' && !city && !pin) return setErr('Choose the city.');
    if (mode === 'TRIP' && (!origin || !dest)) return setErr('Choose where the trip started and ended.');
    if (mode === 'NOT_SURE' && !pin) return setErr('Tap the map to drop a pin near where you think it happened.');
    if (fromH < toH) return setErr('The start of the time window must be before the end.');
    setBusy(true);
    const fd = new FormData();
    if (audio && !noAi) fd.append('audio', new File([audio], `voice.${audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'}`, { type: audio.type }));
    fd.append('text', text); fd.append('locationMode', mode); fd.append('isStolen', String(stolen));
    if (category) fd.append('category', category);
    if (colour.trim()) fd.append('colour', colour.trim());
    if (brand.trim()) fd.append('brand', brand.trim());
    if (mode === 'OTHER_CITY') fd.append('lostCityId', city);
    if (mode === 'TRIP') { fd.append('transport', transport); fd.append('origin', origin); fd.append('destination', dest); }
    if (pin) { fd.append('pinLat', String(pin.lat)); fd.append('pinLon', String(pin.lon)); fd.append('radiusKm', String(radius)); }
    fd.append('timeFrom', String(Date.now() - fromH * 3600e3)); fd.append('timeTo', String(Date.now() - toH * 3600e3));
    try { const r = await api('/api/reports', { body: fd }); toast('Report saved', `${r.code} · the agent is searching`); router.push(`/reports/${r.id}`); }
    catch (e) { const x = e as ApiError; if (['AI_BUSY', 'AI_LIMIT', 'AI_NOT_CONFIGURED'].includes(x.code || '')) { setManual(true); setAudio(null); } setErr(x.message); setBusy(false); }
  };
  if (!me) return null;

  const stationOrCityOptions = (train ? ref?.stations.map(s => ({ id: s.id, name: `Gare ${s.name}` })) : ref?.cities)?.map(s => <option key={s.id} value={s.id}>{s.name}</option>);
  const hasDescription = !!(audio || text.trim() || category);
  const hasPlace = mode === 'MY_CITY' ? !!(home || pin) : mode === 'OTHER_CITY' ? !!(city || pin) : mode === 'TRIP' ? !!(origin && dest) : !!pin;
  const missing = [!hasDescription && 'a description', noAi && !category && 'the category', !hasPlace && 'the place'].filter(Boolean).join(', ');
  const pinPoint = pin ? [{ id: 'pin', lat: pin.lat, lon: pin.lon, color: '#E5484D', label: 'Your pin' }] : [];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <Panel title="1. What did you lose?" icon="search">
          {!noAi ? <Recorder onChange={setAudio} /> : <Notice tone="sand">{ai.configured ? 'The AI is not available right now, so fill the details by hand. Matching still works on the category, colour, brand, place and time you give.' : 'Voice notes need speech-to-text, which is not configured on this server. Type your description and choose the category.'}</Notice>}
          <Field label={!noAi ? 'Or type it (any language)' : 'Description'}><Textarea className="min-h-24 rounded-xl" value={text} onChange={e => setText(e.target.value)} placeholder="e.g. Nsit l-écouteurs bida dyal Apple f tran men Tanja l Knitra, fihom sticker…" /></Field>
          <Field label={noAi ? 'Category (required)' : 'Category (optional, AI detects it)'}><Select value={category} onChange={e => setCategory(e.target.value)}><option value="">{noAi ? 'Choose…' : 'Let the agent decide'}</option>{ref?.categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
          {noAi && <div className="grid gap-3 sm:grid-cols-2"><Field label="Colour"><input className={CONTROL_CLASS} value={colour} onChange={e => setColour(e.target.value)} placeholder="e.g. white" /></Field><Field label="Brand"><input className={CONTROL_CLASS} value={brand} onChange={e => setBrand(e.target.value)} placeholder="e.g. Apple" /></Field></div>}
          <Check checked={stolen} onChange={e => setStolen(e.target.checked)}>It was stolen, not lost</Check>
          {ai.configured && <Check checked={manual} onChange={e => setManual(e.target.checked)}>Fill the details by hand (no AI)</Check>}
          {stolen && <Notice tone="red" emoji="siren" title="Stolen: report it to the police first">File a complaint at the nearest police station (or Gendarmerie outside cities). REVIA keeps searching, charges 0 MAD and flags the case for anti-fraud review.</Notice>}
        </Panel>
        <Panel title="2. When?" icon="clock">
          <Field label={<>Last time you had it: <b className="text-foreground">{ago(fromH)}</b></>}><input type="range" min={0} max={168} value={fromH} onChange={e => setFromH(+e.target.value)} /></Field>
          <Field label={<>When you noticed it was gone: <b className="text-foreground">{ago(toH)}</b></>}><input type="range" min={0} max={168} value={toH} onChange={e => setToH(+e.target.value)} /></Field>
        </Panel>
      </div>
      <Panel title="3. Where?" icon="pin">
        <div className="grid gap-2 sm:grid-cols-2">{MODES.map(m => <Choice key={m.id} selected={mode === m.id} title={m.t} detail={m.d} onClick={() => { setMode(m.id); setPin(null); }} />)}</div>
        {mode === 'MY_CITY' && <p className="text-sm text-muted-foreground">{home ? <>Searching around <b>{home.name}</b>. Tap the map to add a precise pin (optional).</> : 'Set your home city in Profile, or drop a pin.'}</p>}
        {mode === 'OTHER_CITY' && <Field label="City"><Select value={city} onChange={e => setCity(e.target.value)}><option value="">Choose…</option>{ref?.cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
        {mode === 'TRIP' && <>
          <div className="flex flex-wrap gap-1.5">{TRANSPORT.map(t => <Button key={t.id} size="sm" variant={transport === t.id ? 'default' : 'outline'} className="rounded-full" onClick={() => setTransport(t.id)}>{t.t}</Button>)}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From"><Select value={origin} onChange={e => setOrigin(e.target.value)}><option value="">Choose…</option>{stationOrCityOptions}</Select></Field>
            <Field label="To"><Select value={dest} onChange={e => setDest(e.target.value)}><option value="">Choose…</option>{stationOrCityOptions}</Select></Field>
          </div>
          {route && <Notice tone={route.geometry.length ? 'teal' : 'red'}>{route.note}</Notice>}
        </>}
        {(mode === 'NOT_SURE' || pin) && <Field label={<>Search radius around the pin: <b className="text-foreground">{radius} km</b> (widens to the region on day 3 and all of Morocco on day 7)</>}><input type="range" min={1} max={50} value={radius} onChange={e => setRadius(+e.target.value)} /></Field>}
        {mode === 'NOT_SURE' && <PlaceSearch placeholder="Jump to a place…" onPick={p => setPin({ lat: p.lat, lon: p.lon })} />}
        {ref && <LazyMap tileUrl={ref.tileUrl} height={340} onClick={mode === 'TRIP' ? undefined : (lat, lon) => setPin({ lat, lon })}
          lines={route?.geometry.length ? [{ coords: route.geometry, color: '#0F766E', weight: 5 }] : []}
          circles={pin ? [{ lat: pin.lat, lon: pin.lon, radiusKm: radius }] : []}
          points={[...pinPoint, ...ref.points.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, radius: 6, color: '#14B8A6', label: p.name }))]}
          fit={fit} />}
        {err && <Notice tone="red">{err}</Notice>}
        <p className="text-sm text-muted-foreground" aria-live="polite">{missing ? `Still needed: ${missing}.` : 'Ready to send.'}</p>
        <Button className="h-11 text-base" onClick={submit} disabled={busy}>{busy ? <><Spinner /> {audio ? 'Transcribing and searching…' : 'Searching…'}</> : 'Save report and start searching'}</Button>
      </Panel>
    </div>
  );
}
