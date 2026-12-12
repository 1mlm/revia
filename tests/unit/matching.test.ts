import { describe, it, expect } from 'vitest';
import { catScore, colourScore, brandScore, timeScore, levelFor } from '@/lib/matching';

const H = 3600e3;
describe('catScore', () => {
  it('gives 1 for the same category', () => { expect(catScore('earbuds', 'earbuds')).toBe(1); });
  it('gives 0.5 for a related category (phone vs tablet)', () => { expect(catScore('phone', 'tablet')).toBe(0.5); });
});
describe('colourScore', () => {
  it('treats French "blanc" and "white" as the same colour family', () => { expect(colourScore('blanc', 'white')).toBe(0.8); });
});
describe('brandScore', () => {
  it('matches "Apple" inside "Apple AirPods Pro"', () => { expect(brandScore('Apple', 'Apple AirPods Pro')).toBe(1); });
});
describe('timeScore', () => {
  it('gives 0 when the item was found before it was lost', () => { const from = Date.now(); expect(timeScore(from - 5 * H, from, from + H)).toBe(0); });
  it('gives 1 when found within a day of the loss', () => { const from = Date.now(); expect(timeScore(from + 3 * H, from, from + H)).toBe(1); });
});
describe('levelFor', () => {
  it('widens to the region on day 3 and all of Morocco on day 7', () => {
    expect(levelFor(1)).toBe('LOCAL'); expect(levelFor(3)).toBe('REGION'); expect(levelFor(7)).toBe('NATIONAL');
  });
});
