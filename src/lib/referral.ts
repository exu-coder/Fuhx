export const REFERRAL_RATE = 0.1;
const KEY = "arafat-ref";
const MAX_AGE = 30 * 24 * 3600 * 1000;

export const referralLink = (origin: string, code: string) => `${origin}/auth?ref=${encodeURIComponent(code)}`;

/** Mirrors the server: 10% of the net charged amount, rounded to paisa. */
export const referralCommission = (price: number, refunded = 0) => Math.max(0, Math.round((price - refunded) * REFERRAL_RATE * 100) / 100);

export function cleanRefCode(v: string | null | undefined): string | null {
  const c = (v ?? "").trim().toUpperCase();
  return /^FHX\d{8}$/.test(c) ? c : null;
}

export function storeRef(code: string) {
  try { localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() })); } catch { /* storage off */ }
  document.cookie = `${KEY}=${code};path=/;max-age=${MAX_AGE / 1000};samesite=lax;secure`;
}

export function readRef(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { code?: string; at?: number } | null;
    if (v?.code && Date.now() - (v.at ?? 0) < MAX_AGE) return cleanRefCode(v.code);
  } catch { /* ignore */ }
  return cleanRefCode(document.cookie.match(/(?:^|; )arafat-ref=([^;]+)/)?.[1]);
}

export function clearRef() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  document.cookie = `${KEY}=;path=/;max-age=0`;
}
