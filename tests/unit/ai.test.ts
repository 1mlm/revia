import { describe, it, expect } from 'vitest';
import { toGemini, pickProvider, backoffMs, retryHintSec } from '@/lib/ai/providers';
import { dayKey } from '@/lib/limits';
import { isKpiExcluded } from '@/lib/metrics';

describe('toGemini (JSON Schema → Gemini responseSchema)', () => {
  it('turns ["string","null"] into a nullable STRING and keeps required fields and their order', () => {
    const out = toGemini({ type: 'object', required: ['colour', 'brand'], properties: { colour: { type: ['string', 'null'] }, brand: { type: 'string' } }, additionalProperties: false });
    expect(out).toEqual({ type: 'OBJECT', required: ['colour', 'brand'], propertyOrdering: ['colour', 'brand'], properties: { colour: { type: 'STRING', nullable: true }, brand: { type: 'STRING' } } });
  });
  it('drops null from enums and converts array items', () => {
    const out = toGemini({ type: 'array', items: { type: ['string', 'null'], enum: ['TRAIN', 'BUS', null] } });
    expect(out).toEqual({ type: 'ARRAY', items: { type: 'STRING', nullable: true, enum: ['TRAIN', 'BUS'] } });
  });
});
describe('pickProvider', () => {
  it('uses Gemini when AI_PROVIDER=gemini and a Gemini key is set, even if an OpenAI key exists', () => {
    expect(pickProvider({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o' })).toBe('gemini');
  });
  it('falls back to the only key available and returns null when there is none', () => {
    expect(pickProvider({ AI_PROVIDER: 'gemini', OPENAI_API_KEY: 'o' })).toBe('openai');
    expect(pickProvider({ GEMINI_API_KEY: '  ' })).toBeNull();
  });
});
describe('backoffMs', () => {
  it('follows the provider hint and caps it at 20 s', () => { expect(backoffMs(0, 3)).toBe(3250); expect(backoffMs(0, 90)).toBe(20000); });
  it('doubles without a hint (no jitter when rand = 0.5)', () => { expect(backoffMs(0, null, () => 0.5)).toBe(1000); expect(backoffMs(2, null, () => 0.5)).toBe(4000); });
});
describe('retryHintSec', () => {
  it('reads the Gemini "retryDelay" from a 429 body', () => { expect(retryHintSec(null, '{"details":[{"retryDelay": "37s"}]}')).toBe(37); });
});
describe('dayKey', () => {
  it('gives the UTC calendar day used for the daily AI allowance', () => { expect(dayKey(Date.UTC(2026, 11, 12, 23, 59))).toBe('2026-12-12'); });
});
describe('isKpiExcluded', () => {
  it('leaves "AI busy" and "no key" out of the error-rate KPI but counts real failures', () => {
    expect(isKpiExcluded('AI_BUSY')).toBe(true); expect(isKpiExcluded('AI_NOT_CONFIGURED')).toBe(true); expect(isKpiExcluded('AI_FAILED')).toBe(false); expect(isKpiExcluded(undefined)).toBe(false);
  });
});
