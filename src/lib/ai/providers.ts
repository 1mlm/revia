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

/* ---------------- OpenAI ---------------- */
function openai(): Provider {
  const key = process.env.OPENAI_API_KEY!, base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const H = { Authorization: `Bearer ${key}` };
  async function call(path: string, init: RequestInit) {
    const r = await fetch(base + path, { ...init, headers: { ...H, ...(init.headers || {}) }, signal: AbortSignal.timeout(90_000) });
    if (!r.ok) throw new AiFailed(`OpenAI ${path} ${r.status}: ${(await r.text()).slice(0, 300)}`);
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
function toGemini(s: any): any {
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
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  async function gen(body: unknown) {
    const r = await fetch(`${base}/v1beta/models/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
    if (!r.ok) throw new AiFailed(`Gemini ${r.status}: ${(await r.text()).slice(0, 300)}`);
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
      const r = await fetch(`${base}/v1beta/models/${em}:embedContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ content: { parts: [{ text: text.slice(0, 6000) }] } }), signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new AiFailed(`Gemini embed ${r.status}`);
      const j = await r.json(); return j.embedding?.values as number[];
    }
  };
}

export function provider(): Provider {
  const pref = (process.env.AI_PROVIDER || '').toLowerCase();
  const hasO = !!process.env.OPENAI_API_KEY, hasG = !!process.env.GEMINI_API_KEY;
  if ((pref === 'gemini' && hasG) || (!hasO && hasG)) return gemini();
  if (hasO) return openai();
  throw new AiNotConfigured('No AI key configured. Add OPENAI_API_KEY or GEMINI_API_KEY to .env and restart.');
}
export const aiStatus = () => { try { const p = provider(); return { configured: true, provider: p.name, model: p.model }; } catch { return { configured: false as const } } };
