export const LIKE_STEP = 220;
/** Billing base inside each 220-like unit: delivering this many counts as the full unit. */
export const LIKE_BASE = 200;
/** 7 days x 220 likes. */
export const CUSTOM_MIN = 1540;
export const CUSTOM_MIN_MESSAGE = "1540 এর নিচে auto like নিতে পারবেন না !";

/** Converts Bangla digits to English and strips everything that is not 0-9. */
export function toEnglishDigits(v: string): string {
  return v.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).replace(/[^0-9]/g, "").slice(0, 7);
}
/** Returns the warning when a custom amount is below the minimum, otherwise null. */
export function customLikesError(n: number): string | null {
  return !Number.isFinite(n) || n < CUSTOM_MIN ? CUSTOM_MIN_MESSAGE : null;
}

/** Snap a custom like amount to the nearest multiple of 220, never below the CUSTOM_MIN minimum. */
export function snapCustomLikes(n: number): number {
  if (Number.isFinite(n) && n >= CUSTOM_MAX - LIKE_STEP / 2) return CUSTOM_MAX;
  const minSteps = Math.ceil(CUSTOM_MIN / LIKE_STEP);
  const steps = Math.max(minSteps, Math.round((Number.isFinite(n) ? n : 0) / LIKE_STEP));
  return steps * LIKE_STEP;
}

/** 1 lakh likes is a fixed round amount: 450 units (৳1800 at ৳4). */
export const CUSTOM_MAX = 100_000;
export const CUSTOM_MAX_UNITS = 450;
export function customPrice(likes: number, pricePer220: number): number {
  if (likes === CUSTOM_MAX) return Math.round(CUSTOM_MAX_UNITS * pricePer220 * 100) / 100;
  return Math.round((likes / LIKE_STEP) * pricePer220 * 100) / 100;
}

/** Reseller like price: rate per 220-like unit of total likes, never above the normal price. */
export function resellerLikePrice(normalPrice: number, totalLikes: number, ratePerUnit: number): number {
  if (!(ratePerUnit > 0) || !(totalLikes > 0)) return normalPrice;
  if (totalLikes === CUSTOM_MAX) return Math.min(normalPrice, Math.round(CUSTOM_MAX_UNITS * ratePerUnit * 100) / 100);
  return Math.min(normalPrice, Math.round((totalLikes / LIKE_STEP) * ratePerUnit * 100) / 100);
}

export const RANKS = [
  { name: "Bronze", min: 0, max: 100 },
  { name: "Silver", min: 101, max: 1000 },
  { name: "Gold", min: 1001, max: 5000 },
  { name: "Platinum", min: 5001, max: 10000 },
  { name: "Diamond", min: 10001, max: 25000 },
  { name: "Heroic", min: 25001, max: 50000 },
  { name: "Master", min: 50001, max: 100000 },
  { name: "Grand Master", min: 100001, max: Infinity },
] as const;

export function rankFor(spend: number) {
  let idx = 0;
  RANKS.forEach((r, i) => {
    if (spend >= r.min) idx = i;
  });
  const r = RANKS[idx] ?? RANKS[0];
  const next = RANKS[idx + 1] as (typeof RANKS)[number] | undefined;
  const pct = next ? Math.min(100, Math.max(0, ((spend - r.min) / (next.min - r.min)) * 100)) : 100;
  return { index: idx, rank: r, next, pct, need: next ? Math.max(0, next.min - spend) : 0 };
}

export function maskUid(uid: string) {
  return uid.length > 6 ? uid.slice(0, 4) + "****" + uid.slice(-2) : "****";
}

export function weeklySpend(
  orders: { price: number; status: string; created_at: string }[],
  now: number,
) {
  const start = now - 7 * 24 * 60 * 60 * 1000;
  return orders
    .filter(
      (o) =>
        o.status === "completed" &&
        Date.parse(o.created_at) >= start &&
        Date.parse(o.created_at) <= now,
    )
    .reduce((sum, o) => sum + Number(o.price), 0);
}

export function isValidCatalogProduct(price: number, likes: number, fulfillment: string) {
  return (
    Number.isFinite(price) &&
    price > 0 &&
    (fulfillment !== "likes" || (Number.isInteger(likes) && likes > 0 && (likes % LIKE_STEP === 0 || likes === CUSTOM_MAX)))
  );
}
/** Bangladesh mobile number: 11 digits starting 013–019. */
export const BD_PHONE = /^01[3-9]\d{8}$/;
export function normalizePhone(v: string) { const d = v.replace(/\D/g, ""); return d.startsWith("880") ? "0" + d.slice(3) : d; }
/** Asia/Dhaka (UTC+6, no DST) calendar date as YYYY-MM-DD. */
export function dhakaDate(at: Date | number = Date.now()) { return new Date(+at + 6 * 3600_000).toISOString().slice(0, 10); }
/** UTC instant of 12:00 AM Dhaka on the day containing `at`. */
export function dhakaDayStart(at: Date | number = Date.now()) { return new Date(Date.parse(dhakaDate(at) + "T00:00:00Z") - 6 * 3600_000); }
export const MAX_ADMIN_DEVICES = 3;
export function canApproveDevice(approvedCount: number) { return approvedCount < MAX_ADMIN_DEVICES; }
export const AUTO_LIKE_DAILY_CAP = 220;
export function dailyAutoLikes(likes: number) { return Math.max(0, Math.min(likes, AUTO_LIKE_DAILY_CAP)); }
/** Read how many likes the like API actually delivered. Uses LikesGivenByAPI, else after-before. */
export function parseLikesGiven(body: unknown): number {
  if (!body || typeof body !== "object") return 0;
  const b = body as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
  const given = num(b["LikesGivenByAPI"] ?? b["likes_given"] ?? b["likesAdded"]);
  if (Number.isFinite(given) && given > 0) return Math.max(0, Math.floor(given));
  const diff = num(b["LikesafterCommand"]) - num(b["LikesbeforeCommand"]);
  return Number.isFinite(diff) ? Math.max(0, Math.floor(diff)) : 0;
}
/** Charge for delivered likes (mirrors SQL like_charge): in 220-unit orders, reaching 200 per unit is the full price;
 * below that, charge per 200-like base. Legacy non-220 orders keep plain proportional billing. */
export function partialCharge(price: number, ordered: number, delivered: number) {
  const d = Math.min(Math.max(0, Math.floor(delivered)), ordered);
  const base = ordered % LIKE_STEP === 0 ? (ordered / LIKE_STEP) * LIKE_BASE : ordered;
  const charge = ordered <= 0 || d <= 0 ? 0 : d >= base ? price : Math.round((price * d) / base * 100) / 100;
  return { delivered: d, charge, refund: Math.round((price - charge) * 100) / 100 };
}
/** Likes to request in the next auto-like send (max 220/day). */
export function nextAutoLikeBatch(left: number) { return Math.max(0, Math.min(AUTO_LIKE_DAILY_CAP, left)); }
/** Orders above this many likes are delivered as a daily auto-like package. */
export const INSTANT_MAX_LIKES = 220;

/** Live support is open 08:00–24:00 Asia/Dhaka (UTC+6, no DST). */
export function isSupportOpen(now: Date = new Date()) {
  const h = (now.getUTCHours() + 6) % 24;
  return h >= 8;
}

/** Every multi-day like order (more than one daily batch) gets its first 220 likes instantly; the rest go 220/day. */
export const INSTANT_FIRST_MIN_DAYS = 2;
export function instantFirstBatch(totalLikes: number) { return Math.ceil(totalLikes / AUTO_LIKE_DAILY_CAP) >= INSTANT_FIRST_MIN_DAYS; }
/** Serialized queue dispatches immediately after the preceding request completes. */
export const API_GAP_MS = 0;
/** Missed-only force like targets subscriptions with zero likes delivered today. */
export function isMissedToday(deliveredToday: number) { return deliveredToday <= 0; }
/** Move the preferred API pointer one step (wraps around). */
export function shiftPointer(current: number, length: number, dir: 1 | -1) { if (length <= 0) return -1; const c = current < 0 ? (dir === 1 ? -1 : 0) : current; return ((c + dir) % length + length) % length; }

/** Each user may send at most this many direct messages per chat per Bangladesh day. */
export const DAILY_DM_LIMIT = 20;
/** Direct messages are deleted after this many days. */
export const DM_RETENTION_DAYS = 7;

export type Coupon = { bonus_type: string; bonus_value: number | string; max_bonus: number | string | null };
/** Deposit coupon bonus (mirrors settle_gateway_payment SQL). */
export function couponBonus(c: Coupon, amount: number) {
  let b = c.bonus_type === "percent" ? Math.round(amount * Number(c.bonus_value)) / 100 : Number(c.bonus_value);
  if (c.max_bonus != null) b = Math.min(b, Number(c.max_bonus));
  return b;
}

/** Like-API quota day starts at 04:00 AM Dhaka (22:00 UTC of the previous UTC day). */
export function quotaDay(at: Date | number = Date.now()) { return dhakaDate(+at - 4 * 3600_000); }
/** UTC instant when the current quota day began (04:00 AM Dhaka). */
export function quotaDayStart(at: Date | number = Date.now()) { return new Date(Date.parse(quotaDay(at) + "T04:00:00Z") - 6 * 3600_000); }
/** Daily auto-like batch may start only from 04:30 AM Dhaka onward. */
export function autoLikeWindowOpen(at: Date | number = Date.now()) { const d = new Date(+at + 6 * 3600_000); return d.getUTCHours() * 60 + d.getUTCMinutes() >= 4 * 60 + 30; }
/** Owner rule: no same-day retry; any remainder waits for the next day's batch. */
export function needsRetry(_delivered: number) { return false; }
/** Per like-API call timeout (owner: 1 minute). */
export const LIKE_API_TIMEOUT_MS = 60_000;
/** Show only the domain of an API URL; path, query and keys stay hidden. */
export function maskApiUrl(url: string) { try { const u = new URL(url); return `${u.host}/•••`; } catch { return "•••"; } }
/** Free tools: per IP/user request caps. */
export const TOOL_LIMIT_PER_MIN = 10;
/** Free tools (Duo, Guild, Bio): 10 uses per signed-in account per 24h, counted per user id only. */
export const TOOL_LIMIT_PER_DAY = 10;

/** Admin-configurable JSON keys for like-API responses (settings key `like_response_map`). */
export type LikeResponseMap = { status_field: string; success_values: (number | string)[]; before_field: string; after_field: string; given_field: string; token_success_field: string; token_sent_field: string };
export const DEFAULT_LIKE_RESPONSE_MAP: LikeResponseMap = {
  status_field: "status", success_values: [1, 2], before_field: "LikesbeforeCommand", after_field: "LikesafterCommand",
  given_field: "LikesGivenByAPI", token_success_field: "Token success", token_sent_field: "Token sent to server",
};
export function normalizeLikeResponseMap(v: unknown): LikeResponseMap {
  const m = { ...DEFAULT_LIKE_RESPONSE_MAP };
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    for (const k of ["status_field", "before_field", "after_field", "given_field", "token_success_field", "token_sent_field"] as const) {
      const x = o[k]; if (typeof x === "string" && x.trim()) m[k] = x.trim().slice(0, 64);
    }
    if (Array.isArray(o["success_values"])) {
      const s = o["success_values"].filter((x): x is number | string => typeof x === "number" || typeof x === "string").slice(0, 10);
      if (s.length) m.success_values = s;
    }
  }
  return m;
}
/** Parse a provider body that may contain several concatenated JSON objects; earlier objects win on key clashes. */
export function parseLikeBody(text: string): unknown {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const objs: Record<string, unknown>[] = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "{") { if (depth++ === 0) start = i; }
    else if (c === "}" && depth > 0 && --depth === 0) {
      try { const o = JSON.parse(text.slice(start, i + 1)); if (o && typeof o === "object" && !Array.isArray(o)) objs.push(o); } catch { /* skip */ }
    }
  }
  return objs.length ? Object.assign({}, ...objs.reverse()) : null;
}
export type LikeOutcome = { kind: "delivered" | "zero" | "api_failed"; delivered: number; format: "standard" | "token" | "unknown" };
/**
 * Format 1 (status field present): success only if status is a success value; delivered = given>0 ? given : after-before.
 * Token counters are ignored in Format 1. Format 2 (no status, token fields): delivered = Token success.
 * Anything else (non-JSON, unknown shape, failing status) is api_failed → partner failover.
 */
export function parseLikeResponse(body: unknown, map: LikeResponseMap = DEFAULT_LIKE_RESPONSE_MAP): LikeOutcome {
  const fail: LikeOutcome = { kind: "api_failed", delivered: 0, format: "unknown" };
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail;
  const b = body as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
  const done = (n: number, format: LikeOutcome["format"]): LikeOutcome => {
    const d = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    return { kind: d > 0 ? "delivered" : "zero", delivered: d, format };
  };
  if (map.status_field in b) {
    const s = b[map.status_field];
    if (!map.success_values.some((v) => String(v) === String(s))) return { ...fail, format: "standard" };
    const given = num(b[map.given_field]);
    if (Number.isFinite(given) && given > 0) return done(given, "standard");
    return done(num(b[map.after_field]) - num(b[map.before_field]), "standard");
  }
  if (map.token_success_field in b || map.token_sent_field in b) {
    const t = num(b[map.token_success_field]);
    return done(Number.isFinite(t) ? t : 0, "token");
  }
  return fail;
}

/** Provider "limit over" replies (HTTP status or body status 429/503 with an error). Instant orders pause until the 04:00 quota reset. */
export function isLikeLimitResponse(httpStatus: number, body: unknown): boolean {
  const b = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  const s = Number(b?.["status"]);
  if (b && "error" in b && (s === 429 || s === 503)) return true;
  return httpStatus === 429 || httpStatus === 503;
}
/** Instant like orders are closed when the limit was hit during the current quota day. */
export function instantLikesClosed(limitDay: string | null | undefined, now: Date | number = Date.now()) {
  return !!limitDay && limitDay === quotaDay(now);
}

/** Finished instant-order statuses that lock a UID until the 04:00 Dhaka reset (0 likes counts as a hit). */
export const uidLockStatuses = ["completed", "refunded"] as const;

/** Admin refunds are allowed only for failed/processing orders that delivered nothing; successful orders are never refunded. */
export function canAdminRefund(o: { status: string; delivered_likes?: number | null; price?: number | string; refunded_amount?: number | string }): boolean {
  if (!["failed", "processing"].includes(o.status)) return false;
  if (Number(o.delivered_likes ?? 0) > 0) return false;
  return Number(o.refunded_amount ?? 0) < Number(o.price ?? Infinity);
}

/** Taka value of undelivered likes at the price the buyer actually paid (reseller or normal). */
export function refundValue(paidPrice: number, likesLeft: number, likesTotal: number): number {
  if (!(likesTotal > 0) || !(likesLeft > 0) || !(paidPrice > 0)) return 0;
  return Math.round(paidPrice * Math.min(likesLeft, likesTotal) / likesTotal * 100) / 100;
}
/** Auto-like packages stop sending when 150 or fewer likes remain; that remainder is refunded at the paid price (mirrors SQL settle_auto_like_remainders). */
export const REMAINDER_REFUND_MAX = 150;
export function remainderRefund(paidPrice: number, likesLeft: number, likesTotal: number): number {
  return likesLeft > 0 && likesLeft <= REMAINDER_REFUND_MAX ? refundValue(paidPrice, likesLeft, likesTotal) : 0;
}

/** Same item re-ordered within this window asks for confirmation first. */
export const REPEAT_ORDER_WINDOW_MS = 10_000;
export function isRepeatOrder(last: { key: string; at: number } | null, key: string, now: number): boolean {
  return !!last && last.key === key && now - last.at >= 0 && now - last.at < REPEAT_ORDER_WINDOW_MS;
}
