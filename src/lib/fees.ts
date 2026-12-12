/** Fee tiers, splits and unit economics (MAD). Shared by server and client. */
export const CATEGORIES = [
  'id_card', 'passport', 'driving_licence', 'bank_card',
  'keys', 'umbrella', 'clothes', 'bottle', 'notebook',
  'wallet', 'bag', 'earbuds', 'glasses', 'watch',
  'phone', 'laptop', 'tablet', 'camera', 'jewellery',
  'other'
] as const;
export type Category = (typeof CATEGORIES)[number];
export const DOCUMENT_CATEGORIES: Category[] = ['id_card', 'passport', 'driving_licence', 'bank_card'];
export const CATEGORY_LABEL: Record<Category, string> = {
  id_card: 'National ID card (CNIE)', passport: 'Passport', driving_licence: 'Driving licence', bank_card: 'Bank card',
  keys: 'Keys', umbrella: 'Umbrella', clothes: 'Clothes', bottle: 'Bottle', notebook: 'Notebook',
  wallet: 'Wallet', bag: 'Bag', earbuds: 'Earbuds / headphones', glasses: 'Glasses', watch: 'Watch',
  phone: 'Phone', laptop: 'Laptop', tablet: 'Tablet', camera: 'Camera', jewellery: 'Jewellery', other: 'Other item'
};
export type Tier = 'FREE' | 'A' | 'B' | 'C';
export const TIER_FEE: Record<Tier, number> = { FREE: 0, A: 25, B: 50, C: 100 };
export function tierFor(cat: string | null | undefined): Tier {
  const c = (cat || 'other') as Category;
  if (DOCUMENT_CATEGORIES.includes(c)) return 'FREE';
  if (['keys', 'umbrella', 'clothes', 'bottle', 'notebook'].includes(c)) return 'A';
  if (['phone', 'laptop', 'tablet', 'camera', 'jewellery'].includes(c)) return 'C';
  return 'B'; // wallet, bag, earbuds, glasses, watch, other
}
export const isDocumentCategory = (c?: string | null) => !!c && DOCUMENT_CATEGORIES.includes(c as Category);

export const SPLITS = { POINT: { finder: 0.5, revia: 0.35, point: 0.15 }, DIRECT: { finder: 0.65, revia: 0.35, point: 0 } } as const;
export const ECON = { cardRate: 0.02, aiCostMad: 0.1, disputeRate: 0.05 };
export const HANDOVER_MODES = ['POINT_PICKUP', 'TRANSFER', 'SAFE_SPOT', 'COURIER', 'PROXY'] as const;
export type HandoverMode = (typeof HANDOVER_MODES)[number];
/** transfer/courier pricing (estimates until partner contracts exist) */
export const transferFee = (distKm: number) => Math.max(20, Math.round((20 + distKm * 0.06) / 5) * 5);
export const courierFee = (distKm: number) => Math.max(30, Math.round((30 + distKm * 0.08) / 5) * 5);

export function quote(opts: { category: string; isDocument: boolean; isStolen: boolean; mode: HandoverMode; tipMad?: number; distKm?: number }) {
  const tier: Tier = opts.isDocument ? 'FREE' : tierFor(opts.category);
  const free = opts.isStolen || tier === 'FREE';
  const fee = free ? 0 : TIER_FEE[tier];
  const extra = opts.mode === 'TRANSFER' ? transferFee(opts.distKm || 0) : opts.mode === 'COURIER' ? courierFee(opts.distKm || 0) : 0;
  const tip = free ? 0 : Math.max(0, Math.round(opts.tipMad || 0));
  const sp = opts.isStolen ? { finder: 0, revia: 0, point: 0 } : opts.mode === 'SAFE_SPOT' ? SPLITS.DIRECT : SPLITS.POINT;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const split = { finder: r2(fee * sp.finder), point: r2(fee * sp.point), revia: r2(fee * sp.revia) };
  const econ = { card: r2(fee * ECON.cardRate), ai: fee ? ECON.aiCostMad : 0, reserve: r2(fee * ECON.disputeRate) };
  return { tier, fee, extra, tip, total: fee + extra + tip, pct: sp, split, econ: { ...econ, net: r2(split.revia - econ.card - econ.ai - econ.reserve) }, free, stolen: opts.isStolen };
}
