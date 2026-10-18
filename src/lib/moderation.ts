import 'server-only';
import { moderateMessage, aiStatus } from './ai';

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const STOP = new Set('the a an on of and with near its it is in to at by for from this that there has have une un le la les des du de et sur avec pres dans est'.split(' '));

/** Deterministic first layer (always on, no AI): returns a block decision or null if the message passes. */
export function ruleCheck(text: string, sealed: string[]): { allowed: false; reason: string; layer: 'rules' } | null {
  const t = norm(text);
  const digits = t.replace(/[^\d+]/g, '');
  if (/(\+?212|\b0)[\s.-]?[5-7](?:[\s.-]?\d){8}\b/.test(t) || /\+\d{8,}/.test(digits) || /\d{9,}/.test(digits)) return { allowed: false, reason: 'Phone numbers are not allowed. Keep contact inside REVIA.', layer: 'rules' };
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(t)) return { allowed: false, reason: 'Email addresses are not allowed. Keep contact inside REVIA.', layer: 'rules' };
  if (/(whatsapp|wa\.me|telegram|instagram|insta|snap(chat)?|facebook|messenger)\b/.test(t) && /(@|\d|add me|contact me|ajoute|zid)/.test(t)) return { allowed: false, reason: 'Social media handles are not allowed. Keep contact inside REVIA.', layer: 'rules' };
  if (/\b(rue|avenue|av\.|bd|boulevard|street|road|derb|hay|lotissement|residence|immeuble|imm\.?|appartement|apt|etage)\b[^.]{0,30}\d|\d+[^.]{0,6}\b(rue|avenue|street|road|derb|bd|boulevard)\b/.test(t)) return { allowed: false, reason: 'Street addresses are not allowed. Meet at a REVIA Point or a suggested Safe Spot.', layer: 'rules' };
  if (/\b(cash|en espece|liquide|virement|\brib\b|iban|wafacash|cash ?plus|western union|paypal|mobile money|pay (you|me) directly|send (me )?money|bank account|compte bancaire|outside the app|hors de l.?app|flous? direct)\b/.test(t)) return { allowed: false, reason: 'Payments outside REVIA are not allowed. The escrow protects both of you.', layer: 'rules' };
  for (const s of sealed) {
    const kw = norm(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w));
    const hit = kw.filter(w => t.includes(w)).length;
    if (kw.length >= 2 && hit >= Math.min(3, Math.ceil(kw.length * 0.6))) return { allowed: false, reason: 'This message describes a sealed detail. Those stay private, even in chat.', layer: 'rules' };
  }
  return null;
}

/** Rules first, then the AI moderator (semantic) when configured. */
export async function moderate(text: string, sealed: string[], useAi = true) {
  const blocked = ruleCheck(text, sealed);
  if (blocked) return blocked;
  if (!useAi || !aiStatus().configured) return { allowed: true, reason: '', layer: 'rules-only' };
  try {
    const r = await moderateMessage(text, sealed);
    return { allowed: r.allowed, reason: r.allowed ? '' : r.reason || 'This message breaks the chat rules.', layer: 'ai' };
  } catch { return { allowed: true, reason: '', layer: 'rules-only' }; } // AI busy: the rule layer already ran, chat keeps working
}
