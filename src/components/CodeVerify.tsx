'use client';
import { useEffect, useRef, useState } from 'react';
import { api, mad } from './api';
import { useApp } from './Shell';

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
    <div className="col" style={{ gap: 10 }}>
      <div className="row"><input className="inp" style={{ fontFamily: 'ui-monospace,monospace', fontSize: 22, letterSpacing: 6, maxWidth: 220 }} inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /><button className="btn" disabled={code.length !== 6 || busy} onClick={() => verify()}>{busy ? <span className="spin" /> : 'Check code'}</button><button className="btn ghost" onClick={() => setScan(s => !s)}>{scan ? 'Stop camera' : 'Scan QR'}</button></div>
      {scan && <video ref={video} muted playsInline style={{ width: '100%', maxWidth: 360, borderRadius: 12, background: '#000' }} />}
      {err && <div className="notice red small">{err}</div>}
      {sum && <div className="notice teal" style={{ alignItems: 'center' }}>
        <img src={sum.photoUrl} alt="" style={{ width: 90, height: 90, objectFit: 'contain', background: '#fff', borderRadius: 10 }} />
        <div className="grow"><div className="h">{sum.itemCode} · {sum.item}</div><div className="small">To {sum.owner}{sum.proxyName ? ` via proxy ${sum.proxyName}` : ''} · {sum.mode.replace('_', ' ').toLowerCase()} · {mad(sum.totalMad)} in escrow</div><div className="small b" style={{ marginTop: 4 }}>{check}</div></div>
        <button className="btn" disabled={busy} onClick={() => verify(code, true)}>Release item</button>
      </div>}
    </div>
  );
}
