import { z } from 'zod';
export const SMS_DEFAULT_PRICE_PAISE = 130;
export const SMS_TIMEOUT_MS = 25000;
/** Owner's number: SMS to it is always refused (client and server). */
export const PROTECTED_NUMBERS = ['01000000000'];
/** +8801XXXXXXXXX / 8801XXXXXXXXX / spaced input → 01XXXXXXXXX (what the SMS API receives). */
export function normalizeBdNumber(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('880')) d = d.slice(2);
  return d;
}
export function isProtectedNumber(raw: string): boolean {
  return PROTECTED_NUMBERS.includes(normalizeBdNumber(raw));
}
export const smsInput = z.object({
  number: z.string().transform(normalizeBdNumber).pipe(z.string().regex(/^01[0-9]{9}$/)).refine(v => !isProtectedNumber(v), 'This number is protected'),
  message: z.string().refine(v => v.trim().length > 0).refine(v => Array.from(v).length <= 1000),
});
export function smsPricePaise(value: string | number): number {
  const text = String(value);
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) throw new Error('Invalid price');
  const [whole = '0', fraction = ''] = text.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Invalid price');
  return amount;
}
export type SmsOutcome = 'sent' | 'rejected' | 'uncertain';
export function parseSmsResponse(status: number, body: string, field = 'success'): SmsOutcome {
  let json: unknown;
  try { json = JSON.parse(body); } catch { return 'uncertain'; }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return 'uncertain';
  const value = String((json as Record<string, unknown>)[field]).trim().toLowerCase();
  if (['true','1','yes','ok','success','sent'].includes(value)) return status >= 200 && status < 300 ? 'sent' : 'uncertain';
  if (['false','0','no','failed','failure','error','rejected'].includes(value)) return 'rejected';
  return 'uncertain';
}
