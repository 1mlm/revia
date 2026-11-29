'use client';
import { useEffect, useRef, useState } from 'react';
import { api, mad } from './api';
import { useApp } from './Shell';
import { CONTROL_CLASS, Notice, Spinner } from './ui';
import { Button } from '@/shadcn/ui/button';
import { cn } from '@/shadcn/utils';

type Summary = { itemCode: string; item: string; mode: string; proxyName: string | null; owner: string; totalMad: number; photoUrl: string };
declare global { interface Window { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> } } }

/** Staff (or the finder at a Safe Spot) types or scans the owner's one-time code, checks the item, then releases. */
export default function CodeVerify({ onDone }: { onDone?: () => void }) {
  const { toast } = useApp();
  const [code, setCode] = useState(''), [sum, setSum] = useState<Summary | null>(null), [check, setCheck] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const [scan, setScan] = useState(false); const video = useRef<HTMLVideoElement>(null);
  const verify = async (c = code, confirm = false) => {
    setBusy(true); setErr('');
    try {
      const r = await api('/api/handover/verify', { body: { code: c, confirm } });
      if (r.released) { toast('Released', `${r.summary.itemCode} handed over. Escrow released, Karma updated, chat closed.`); setSum(null); setCode(''); onDone?.(); }
      else { setSum(r.summary); setCheck(r.check); }
    } catch (e) { setErr((e as Error).message); setSum(null); } finally { setBusy(false); }
  };
  useEffect(() => {
    if (!scan) return;
    let stop = false, stream: MediaStream | null = null;
    (async () => {
      if (!window.BarcodeDetector) { setErr('This browser cannot scan QR codes. Type the 6 digits instead.'); setScan(false); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const v = video.current!; v.srcObject = stream; await v.play();
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        while (!stop) {
          const found = await det.detect(v).catch(() => []);
          const raw = found[0]?.rawValue; const m = raw?.match(/(\d{6})/);
          if (m) { setCode(m[1]); setScan(false); verify(m[1]); break; }
          await new Promise(r => setTimeout(r, 250));
        }
      } catch { setErr('Camera unavailable. Type the code instead.'); setScan(false); }
    })();
    return () => { stop = true; stream?.getTracks().forEach(t => t.stop()); };
  }, [scan]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2"><input className={cn(CONTROL_CLASS, 'h-11 max-w-44 text-center font-mono text-2xl tracking-[0.3em] md:text-2xl')} inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /><Button className="h-11" disabled={code.length !== 6 || busy} onClick={() => verify()}>{busy ? <Spinner /> : 'Check code'}</Button><Button variant="outline" className="h-11" onClick={() => setScan(s => !s)}>{scan ? 'Stop camera' : 'Scan QR'}</Button></div>
      {scan && <video ref={video} muted playsInline className="w-full max-w-sm rounded-2xl bg-black" />}
      {err && <Notice tone="red">{err}</Notice>}
      {sum && <Notice title={`${sum.itemCode} · ${sum.item}`}>
        <div className="flex flex-wrap items-center gap-3">
          <img src={sum.photoUrl} alt="" className="size-22 rounded-2xl bg-white object-contain" />
          <div className="min-w-0 flex-1">To {sum.owner}{sum.proxyName ? ` via proxy ${sum.proxyName}` : ''} · {sum.mode.replace('_', ' ').toLowerCase()} · {mad(sum.totalMad)} in escrow<div className="mt-1 font-semibold">{check}</div></div>
          <Button disabled={busy} onClick={() => verify(code, true)}>Release item</Button>
        </div>
      </Notice>}
    </div>
  );
}
