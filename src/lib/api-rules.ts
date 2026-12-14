/** Pure rules for the ARAFAT Like API (docs access, keys, rate limits). Tested in src/test/api-rules.test.ts. */
export const API_MIN_RECHARGE = 200;
export const API_RATE_PER_MIN = 60;
/** `day=N` auto-like orders: 220 likes per day for N days. */
export const API_MIN_DAYS = 7;
export const API_MAX_DAYS = 9999;
export const API_DAYS_MESSAGE = "সর্বনিম্ন সাত দিন থেকে unlimited day পর্যন্ত like কিনতে পারবেন (day=7 থেকে 9999)। Minimum 7 days, maximum 9999 days.";
/** Returns the day count for a valid `day` value, otherwise null (below 7, above 9999, not a whole number). */
export function parseApiDays(raw: string | undefined): number | null {
  const v = (raw ?? "").trim();
  if (!/^\d{1,4}$/.test(v)) return null;
  const n = Number(v);
  return n >= API_MIN_DAYS && n <= API_MAX_DAYS ? n : null;
}
/** No-balance spam: this many insufficient-balance calls within the window lock the account. */
export const NO_BALANCE_LIMIT = 10;
export const NO_BALANCE_WINDOW_MS = 60_000;
export const NO_BALANCE_LOCK_MS = 5 * 60_000;
export function noBalanceShouldLock(failuresInWindow: number) {
  return failuresInWindow >= NO_BALANCE_LIMIT;
}
export const API_POLL_MS = 75_000;
export const API_KEY_PREFIX = "fx_live_";
export const API_KEY_RE = /^fx_live_[A-Za-z0-9]{32}$/;
export const API_SERVER_CODES = ["BD", "IND", "SG", "ID", "TH", "PK", "ME", "BR", "SAC", "NA", "EU", "VN", "TW", "RU"] as const;
export type ApiServerCode = (typeof API_SERVER_CODES)[number];

/** Bot ledger is canonical; only type=deposit contributes, never spending/refunds. */
export function telegramDepositTotal(ledger: unknown): number {
  if (!ledger || typeof ledger !== "object") return 0;
  return Object.values(ledger).reduce((sum: number, entry: unknown) => {
    if (!entry || typeof entry !== "object") return sum;
    const row = entry as Record<string, unknown>;
    const amount = Number(row['amount']);
    return row['type'] === 'deposit' && Number.isFinite(amount) && amount > 0
      ? sum + Math.round(amount * 100) : sum;
  }, 0) / 100;
}

/** Site top-ups currently credit balance/receipts, NOT the bot's transactions ledger. */
export function lifetimeRecharge(siteApproved: number, telegramLedger: number | null) {
  return Math.round((siteApproved + (telegramLedger ?? 0)) * 100) / 100;
}

export function likeDeliveryUrl(template: string, uid: string, likes: number, server: string = "BD") {
  if (!isServerCode(server)) throw new Error("Invalid delivery server");
  const url = new URL(template.replaceAll('{uid}', encodeURIComponent(uid)).replaceAll('{likes}', String(likes)).replaceAll('{server_name}', server));
  url.searchParams.set('server_name', server);
  return url.toString();
}

export function apiEligibility(recharged: number, reseller: boolean) {
  const total = Math.max(0, Math.round((Number(recharged) || 0) * 100) / 100);
  const eligible = reseller || total >= API_MIN_RECHARGE;
  const remaining = eligible ? 0 : Math.round((API_MIN_RECHARGE - total) * 100) / 100;
  const progress = eligible ? 100 : Math.min(100, (total / API_MIN_RECHARGE) * 100);
  return { eligible, recharged: total, remaining, progress, reseller };
}

export function isServerCode(v: string): v is ApiServerCode {
  return (API_SERVER_CODES as readonly string[]).includes(v);
}

export function rateLimited(requestsInLastMinute: number) {
  return requestsInLastMinute >= API_RATE_PER_MIN;
}

export function shortfall(balance: number, price: number) {
  const short = Math.round((price - balance) * 100) / 100;
  return short > 0 ? short : 0;
}

export async function hashApiKey(key: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function newApiKey() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let s = "";
  for (const b of bytes) s += chars[b % 62];
  return API_KEY_PREFIX + s;
}

export function maskApiKey(last4: string) {
  return `${API_KEY_PREFIX}••••••••${last4}`;
}

/** Burst guard on every public API: more than 60 requests in 30 seconds locks the key for 60 seconds. */
export const API_BURST = { limit: 60, windowMs: 30_000, lockMs: 60_000 } as const;
