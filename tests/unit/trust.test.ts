import { describe, it, expect } from 'vitest';
import { ruleCheck } from '@/lib/moderation';
import { codeEquals, canPayNow } from '@/lib/handover';
import { mask } from '@/lib/auth';
import { checkUpload } from '@/lib/storage';
import { normalizePath } from '@/lib/metrics';

const SEALED = ['Small letter Y engraved on the lid', 'Scratch next to the hinge'];
describe('ruleCheck (chat moderation, rule layer)', () => {
  it('blocks a Moroccan phone number', () => { expect(ruleCheck('appelle moi 06 12 34 56 78', SEALED)?.allowed).toBe(false); });
  it('blocks an offer to pay outside the app', () => { expect(ruleCheck('I can pay you cash directly', SEALED)?.allowed).toBe(false); });
  it('blocks a message that gives away a sealed detail', () => { expect(ruleCheck('there is a small letter Y engraved on the lid', SEALED)?.allowed).toBe(false); });
  it('lets a normal message through', () => { expect(ruleCheck('Salam, I can come to the station tomorrow at 5pm', SEALED)).toBeNull(); });
});
describe('codeEquals', () => {
  it('accepts the right code and rejects a wrong one', () => { expect(codeEquals('482913', '482913')).toBe(true); expect(codeEquals('482913', '482914')).toBe(false); });
});
describe('mask', () => {
  it('gives a stable anonymous handle like "Owner #7F3A"', () => {
    const a = mask('Owner', 'report-1', 'user-1');
    expect(a).toMatch(/^Owner #[0-9A-F]{4}$/); expect(mask('Owner', 'report-1', 'user-1')).toBe(a);
  });
});
describe('checkUpload', () => {
  it('rejects a PDF sent as a photo', () => { expect(() => checkUpload('application/pdf', 1000, 'photos')).toThrow(); });
  it('accepts a 2 MB JPEG', () => { expect(checkUpload('image/jpeg', 2e6, 'photos').ext).toBe('jpg'); });
});
describe('normalizePath', () => {
  it('replaces ids so metrics group by route', () => { expect(normalizePath('/api/reports/3f2b8c1e-1d2a-4b5c-9e8f-123456789abc/proof')).toBe('/api/reports/:id/proof'); });
});
describe('canPayNow', () => {
  it('blocks paying for a point pickup before the item is checked in', () => { expect(canPayNow('POINT_PICKUP', 'AWAITING_DROPOFF')).toBe(false); });
  it('allows paying for a Safe Spot meetup while the finder still holds the item', () => { expect(canPayNow('SAFE_SPOT', 'AWAITING_DROPOFF')).toBe(true); });
  it('allows paying for a point pickup once the item is in custody', () => { expect(canPayNow('POINT_PICKUP', 'CUSTODY')).toBe(true); });
});
