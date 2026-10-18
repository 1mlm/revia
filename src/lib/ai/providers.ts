import 'server-only';
/**
 * Thin, dependency-free clients for OpenAI and Google Gemini.
 * Both expose the same interface so the rest of the app never knows which one is configured.
 */
export type Media = { buf: Buffer; mime: string };
export type JsonSchema = Record<string, unknown>;
export interface Provider {
  name: 'openai' | 'gemini';
  model: string;
  json<T>(a: { system: string; user: string; schema: JsonSchema; schemaName: string; image?: Media; audio?: Media; temperature?: number }): Promise<T>;
  transcribe(audio: Media): Promise<{ text: string; language?: string }>;
  embed(text: string): Promise<number[]>;
}
export class AiNotConfigured extends Error {}
export class AiFailed extends Error {}
/** The provider kept answering 429 (rate limit / quota) after our retries. */
export class AiBusy extends Error { constructor(msg: string, public daily = false) { super(msg); } }

/* ---------------- retries (free tiers rate-limit often) ---------------- */
/** Delay before retry number `attempt` (0-based): the provider's own hint if it gave one, else exponential backoff with jitter. Capped at 20 s. */
export function backoffMs(attempt: number, hintSec?: number | null, rand: () => number = Math.random) {
  if (hintSec != null && Number.isFinite(hintSec) && hintSec >= 0) return Math.min(20_000, Math.ceil(hintSec * 1000) + 250);
  return Math.min(20_000, Math.round(1000 * 2 ** attempt * (0.8 + 0.4 * rand())));
}
/** Reads a retry hint from a Retry-After header or a Gemini error body ("retryDelay": "37s"). */
export function retryHintSec(retryAfter: string | null, body: string): number | null {
  if (retryAfter && /^\d+(\.\d+)?$/.test(retryAfter.trim())) return Number(retryAfter);
  const m = body.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/); return m ? Number(m[1]) : null;
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
/** fetch with retries on 429 / 500 / 503 / network errors. Daily-quota 429s are not retried (they won't clear in seconds). */
async function fetchRetry(url: string, init: RequestInit, label: string, timeoutMs = 90_000): Promise<Response> {
  const max = Math.max(0, Number(process.env.AI_MAX_RETRIES ?? 3));
  for (let attempt = 0; ; attempt++) {
    let r: Response | null = null, netErr: unknown = null;
    try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) }); } catch (e) { netErr = e; }
    if (r && r.ok) return r;
    const body = r ? await r.text() : '';
    const status = r?.status ?? 0;
    const daily = status === 429 && /per ?day|PerDay|daily/i.test(body);
    const retryable = !daily && (status === 429 || status === 500 || status === 503 || netErr != null);
    if (!retryable || attempt >= max) {
      if (status === 429) throw new AiBusy(`${label} 429${daily ? ' (daily quota)' : ''}: ${body.slice(0, 200)}`, daily);
      if (netErr) throw new AiFailed(`${label} network error: ${(netErr as Error).message}`);
      throw new AiFailed(`${label} ${status}: ${body.slice(0, 300)}`);
    }
    await sleep(backoffMs(attempt, r ? retryHintSec(r.headers.get('retry-after'), body) : null));
  }
}

/* ---------------- OpenAI ---------------- */
function openai(): Provider {
  const key = process.env.OPENAI_API_KEY!, base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const H = { Authorization: `Bearer ${key}` };
  async function call(path: string, init: RequestInit) {
    const r = await fetchRetry(base + path, { ...init, headers: { ...H, ...(init.headers || {}) } }, `OpenAI ${path}`);
    return r.json();
  }
  return {
    name: 'openai', model,
    async json<T>({ system, user, schema, schemaName, image, audio, temperature = 0.1 }: Parameters<Provider['json']>[0]): Promise<T> {
      const content: unknown[] = [{ type: 'text', text: user }];
      if (image) content.push({ type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.buf.toString('base64')}`, detail: 'high' } });
      if (audio) content.push({ type: 'input_audio', input_audio: { data: audio.buf.toString('base64'), format: audio.mime.includes('wav') ? 'wav' : 'mp3' } });
      const j = await call('/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, temperature, messages: [{ role: 'system', content: system }, { role: 'user', content }], response_format: { type: 'json_schema', json_schema: { name: schemaName, schema, strict: true } } })
      });
      const txt = j.choices?.[0]?.message?.content;
      if (!txt) throw new AiFailed('OpenAI returned no content' + (j.choices?.[0]?.message?.refusal ? ': ' + j.choices[0].message.refusal : ''));
      return JSON.parse(txt) as T;
    },
    async transcribe({ buf, mime }) {
      const fd = new FormData();
      const ext = mime.includes('webm') ? 'webm' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : 'm4a';
      fd.append('file', new Blob([new Uint8Array(buf)], { type: mime }), `voice.${ext}`);
      fd.append('model', process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-transcribe');
      fd.append('response_format', 'json');
      fd.append('prompt', 'Voice note reporting a lost item in Morocco. The speaker may use Moroccan Darija mixed with French, Modern Standard Arabic or English. Transcribe exactly what is said, keeping the original language and script.');
      const j = await call('/audio/transcriptions', { method: 'POST', body: fd });
      return { text: String(j.text || '').trim(), language: j.language };
    },
    async embed(text) {
      const j = await call('/embeddings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: process.env.OPENAI_EMBED_MODEL || 'text-embedding-3-small', input: text.slice(0, 6000) }) });
      return j.data?.[0]?.embedding as number[];
    }
  };
}

/* ---------------- Google Gemini ---------------- */
/** Converts a JSON Schema (as used for OpenAI strict mode) to Gemini's responseSchema format. */
export function toGemini(s: any): any {
  if (!s || typeof s !== 'object') return s;
  const out: any = {};
  let t = s.type;
  if (Array.isArray(t)) { if (t.includes('null')) out.nullable = true; t = t.find((x: string) => x !== 'null'); }
  if (t) out.type = String(t).toUpperCase();
  if (s.description) out.description = s.description;
  if (s.enum) out.enum = s.enum.filter((x: unknown) => x !== null);
  if (s.properties) { out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, toGemini(v)])); out.required = s.required; out.propertyOrdering = Object.keys(s.properties); }
  if (s.items) out.items = toGemini(s.items);
  return out;
}
function gemini(): Provider {
  const key = process.env.GEMINI_API_KEY!, base = (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  async function gen(body: unknown) {
    const r = await fetchRetry(`${base}/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) }, `Gemini ${model}`);
    const j = await r.json();
    const txt = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('');
    if (!txt) throw new AiFailed('Gemini returned no content');
    return txt as string;
  }
  return {
    name: 'gemini', model,
    async json<T>({ system, user, schema, image, audio, temperature = 0.1 }: Parameters<Provider['json']>[0]): Promise<T> {
      const parts: unknown[] = [{ text: user }];
      for (const m of [image, audio]) if (m) parts.push({ inline_data: { mime_type: m.mime, data: m.buf.toString('base64') } });
      const txt = await gen({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts }], generationConfig: { temperature, responseMimeType: 'application/json', responseSchema: toGemini(schema) } });
      return JSON.parse(txt) as T;
    },
    async transcribe(audio) {
      const r = await this.json<{ transcript: string; language: string }>({
        system: 'You transcribe voice notes verbatim. Speakers in Morocco often mix Darija, French, Modern Standard Arabic and English. Keep the original words and script; do not translate.',
        user: 'Transcribe this voice note exactly. Also give the main language (darija, french, arabic, english or mixed).',
        schema: { type: 'object', properties: { transcript: { type: 'string' }, language: { type: 'string' } }, required: ['transcript', 'language'], additionalProperties: false },
        schemaName: 'transcript', audio
      });
      return { text: r.transcript.trim(), language: r.language };
    },
    async embed(text) {
      const em = process.env.GEMINI_EMBED_MODEL || 'gemini-embedding-001';
      const r = await fetchRetry(`${base}/v1beta/models/${em}:embedContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ content: { parts: [{ text: text.slice(0, 6000) }] } }) }, `Gemini embed`, 30_000);
      const j = await r.json(); return j.embedding?.values as number[];
    }
  };
}

/** Free-tier default; check Google AI Studio for the models your project can use and set GEMINI_MODEL. */
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
/** Pure choice of provider from environment variables (unit-tested). */
export function pickProvider(env: Record<string, string | undefined>): 'openai' | 'gemini' | null {
  const pref = (env.AI_PROVIDER || '').trim().toLowerCase();
  const hasO = !!env.OPENAI_API_KEY?.trim(), hasG = !!env.GEMINI_API_KEY?.trim();
  if (pref === 'gemini' && hasG) return 'gemini';
  if (pref === 'openai' && hasO) return 'openai';
  if (hasG && !hasO) return 'gemini';
  if (hasO) return 'openai';
  return null;
}
export function provider(): Provider {
  const p = pickProvider(process.env);
  if (p === 'gemini') return gemini();
  if (p === 'openai') return openai();
  throw new AiNotConfigured('No AI key configured. Add GEMINI_API_KEY (free tier) or OPENAI_API_KEY to .env and restart.');
}
export const aiStatus = () => { try { const p = provider(); return { configured: true, provider: p.name, model: p.model }; } catch { return { configured: false as const } } };
