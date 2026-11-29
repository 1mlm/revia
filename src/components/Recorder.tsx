'use client';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/shadcn/utils';
import { Emoji, Notice } from './ui';

const pickMime = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Real voice note: MediaRecorder + live waveform (AnalyserNode) + timer + playback. Max 2 minutes. */
export default function Recorder({ onChange, max = 120 }: { onChange: (blob: Blob | null) => void; max?: number }) {
  const [state, setState] = useState<'idle' | 'rec' | 'done'>('idle');
  const [secs, setSecs] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const raf = useRef(0), timer = useRef<ReturnType<typeof setInterval> | null>(null), stream = useRef<MediaStream | null>(null), actx = useRef<AudioContext | null>(null);

  const cleanup = () => { cancelAnimationFrame(raf.current); if (timer.current) clearInterval(timer.current); stream.current?.getTracks().forEach(t => t.stop()); actx.current?.close().catch(() => {}); };
  useEffect(() => () => { cleanup(); if (url) URL.revokeObjectURL(url); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    setErr('');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      stream.current = s;
      const mime = pickMime();
      const mr = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      mr.ondataavailable = e => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunks, { type: (mr.mimeType || 'audio/webm').split(';')[0] });
        if (url) URL.revokeObjectURL(url);
        setUrl(URL.createObjectURL(blob)); setState('done'); onChange(blob); cleanup();
      };
      rec.current = mr; mr.start(250); setState('rec'); setSecs(0);
      const t0 = Date.now();
      timer.current = setInterval(() => { const e = (Date.now() - t0) / 1000; setSecs(e); if (e >= max) stop(); }, 200);
      // waveform
      const ctx = new AudioContext(); actx.current = ctx;
      const an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(s).connect(an);
      const data = new Uint8Array(an.fftSize);
      const draw = () => {
        const c = canvas.current; if (!c) return;
        const g = c.getContext('2d')!; const w = (c.width = c.clientWidth * 2), h = (c.height = 96);
        an.getByteTimeDomainData(data);
        g.clearRect(0, 0, w, h); g.fillStyle = '#14B8A6';
        const bars = 64, step = Math.floor(data.length / bars);
        for (let i = 0; i < bars; i++) {
          let peak = 0; for (let j = 0; j < step; j++) peak = Math.max(peak, Math.abs(data[i * step + j] - 128));
          const bh = Math.max(6, (peak / 128) * h * 1.6);
          g.fillRect(i * (w / bars) + 2, (h - bh) / 2, w / bars - 4, Math.min(h, bh));
        }
        raf.current = requestAnimationFrame(draw);
      };
      draw();
    } catch (e) {
      setErr((e as Error).name === 'NotAllowedError' ? 'Microphone permission was refused. Allow it in the browser, or type instead.' : 'Could not start the microphone (it needs HTTPS or localhost).');
      cleanup();
    }
  };
  const stop = () => { if (rec.current?.state === 'recording') rec.current.stop(); };
  const reset = () => { if (url) URL.revokeObjectURL(url); setUrl(null); setState('idle'); setSecs(0); onChange(null); };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <button type="button" className={cn('flex size-18 shrink-0 items-center justify-center rounded-full transition active:scale-95', state === 'rec' ? 'animate-pulse bg-destructive' : 'bg-orange-200 dark:bg-orange-900')} onClick={state === 'rec' ? stop : start} aria-label={state === 'rec' ? 'Stop recording' : 'Start recording'}>
          {state === 'rec' ? <span className="size-5 rounded-md bg-white" /> : <Emoji name="mic" size={40} />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex h-12 items-center overflow-hidden">{state === 'rec' ? <canvas ref={canvas} className="h-12 w-full" /> : state === 'done' && url ? <audio src={url} controls className="w-full" /> : <span className="text-sm text-muted-foreground">Tap the mic and speak in Darija, French, Arabic or English.</span>}</div>
          <div className="flex gap-2 text-xs text-muted-foreground"><span className={cn('font-semibold', state === 'rec' && 'text-destructive')}>{state === 'rec' ? '● REC ' : ''}{fmt(secs)} / {fmt(max)}</span>{state === 'done' && <button type="button" className="ml-auto font-semibold text-destructive" onClick={reset}>Delete & re-record</button>}</div>
        </div>
      </div>
      {err && <Notice tone="red">{err}</Notice>}
    </div>
  );
}
