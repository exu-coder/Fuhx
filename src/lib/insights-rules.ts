// Pure rules for the admin insight panels (VIP leaderboard, API monitor). No I/O here.

/** Statuses that never kept the buyer's money. */
const NO_CHARGE = new Set(["failed", "merged", "cancelled", "charge_failed"]);

/** Money an order really kept: price minus refunds, never below 0; failed/merged rows count 0. */
export function orderNet(price: number | string | null, refunded: number | string | null, status: string): number {
  if (NO_CHARGE.has(status)) return 0;
  const net = Number(price ?? 0) - Number(refunded ?? 0);
  return Number.isFinite(net) && net > 0 ? Math.round(net * 100) / 100 : 0;
}

export type SpendRow = { user_id: string; amount: number };
export type Spender = { userId: string; spent: number; orders: number };

/** Sums spend per user and ranks highest first (ties: more orders first). Zero-spend users are left out. */
export function rankSpenders(rows: SpendRow[], limit: number): Spender[] {
  const by = new Map<string, Spender>();
  for (const r of rows) {
    if (!(r.amount > 0)) continue;
    const s = by.get(r.user_id) ?? { userId: r.user_id, spent: 0, orders: 0 };
    s.spent += r.amount; s.orders += 1;
    by.set(r.user_id, s);
  }
  return [...by.values()]
    .map((s) => ({ ...s, spent: Math.round(s.spent * 100) / 100 }))
    .sort((a, b) => b.spent - a.spent || b.orders - a.orders)
    .slice(0, Math.max(0, limit));
}

export type SpendPeriod = "all" | "30d" | "7d" | "today";

/** Start of the period in Asia/Dhaka (UTC+6, no DST); null = all time. */
export function periodStart(period: SpendPeriod, now = Date.now()): Date | null {
  if (period === "all") return null;
  if (period === "30d") return new Date(now - 30 * 86_400_000);
  if (period === "7d") return new Date(now - 7 * 86_400_000);
  const off = 6 * 3_600_000;
  return new Date(Math.floor((now + off) / 86_400_000) * 86_400_000 - off);
}

/** Seconds left on a lock that started at `at` and lasts `lockMs`; 0 when absent or expired. */
export function lockSecondsLeft(at: string | null | undefined, lockMs: number, now = Date.now()): number {
  if (!at) return 0;
  const left = Date.parse(at) + lockMs - now;
  return left > 0 ? Math.ceil(left / 1000) : 0;
}
