import { describe, it, expect } from 'vitest';
import { tierFor, quote, transferFee, courierFee } from '@/lib/fees';

describe('tierFor', () => {
  it('puts earbuds in tier B (50 MAD)', () => { expect(tierFor('earbuds')).toBe('B'); });
  it('makes ID cards free', () => { expect(tierFor('id_card')).toBe('FREE'); });
});
describe('quote', () => {
  it('splits a 50 MAD pickup with a 20 MAD tip as finder 25 + tip, point 7.5, REVIA 17.5', () => {
    const q = quote({ category: 'earbuds', isDocument: false, isStolen: false, mode: 'POINT_PICKUP', tipMad: 20 });
    expect(q.total).toBe(70);
    expect(q.split).toEqual({ finder: 25, point: 7.5, revia: 17.5 });
  });
  it('charges nothing for a stolen phone', () => {
    const q = quote({ category: 'phone', isDocument: false, isStolen: true, mode: 'POINT_PICKUP' });
    expect(q.fee).toBe(0);
  });
});
describe('transferFee', () => {
  it('rounds 20 + 0.06 MAD/km to the nearest 5 MAD (300 km → 40 MAD)', () => { expect(transferFee(300)).toBe(40); });
});
describe('courierFee', () => {
  it('never goes below 30 MAD', () => { expect(courierFee(0)).toBe(30); });
});
