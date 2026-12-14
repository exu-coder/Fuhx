/** Display-only reference ("was") prices. Never used for charging; real prices stay server-side. */
export const TCP_COMPARE: Record<string, number> = { "normal:15": 340, "normal:30": 500, "voice:30": 990 };
const LIKE_PCTS = [43, 39, 42, 44, 40, 46, 38, 41];
/** Varies the shown discount (38-46%) per price so offers look natural, never a flat 50%. */
export function likeCompareAt(price: number): number {
  if (!(price > 0)) return 0;
  if (price === 4) return 7;
  const pct = LIKE_PCTS[Math.round(price * 7) % LIKE_PCTS.length] ?? 42;
  return Math.ceil(price / (1 - pct / 100));
}
export function tcpCompareAt(bot: "normal" | "voice", days: number, price: number): number {
  return TCP_COMPARE[`${bot}:${days}`] ?? Math.ceil(price / 0.6);
}
export function discountPct(price: number, compareAt: number): number {
  return compareAt > price && price > 0 ? Math.round((1 - price / compareAt) * 100) : 0;
}
