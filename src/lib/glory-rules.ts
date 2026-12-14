/** FFGlory Basic credit shop rules (pure, tested). */
export const GLORY_PACKAGES = [1, 2, 5, 10, 15, 20] as const;
export const GLORY_DEFAULT_PRICE = 85;
export const GLORY_MAX_CREDITS = 100;
export const round2 = (n: number) => Math.round(n * 100) / 100;
/** Total price for credits × quantity at a flat per-credit rate. */
export const gloryPrice = (credits: number, rate: number) => round2(credits * rate);
/** A package can be ordered only when live stock covers it. */
export const gloryAvailable = (credits: number, stock: number) => credits >= 1 && credits <= stock;
/** Wallet purchase: admin accounts always (unlimited); Telegram accounts never; resellers only when the owner allowed it for them. */
export function gloryWalletAllowed(o: { reseller: boolean; resellerWallet: boolean; telegram: boolean; admin?: boolean }) {
  if (o.admin) return true;
  if (o.telegram) return false;
  return !o.reseller || o.resellerWallet;
}
/** Refund for undelivered credits of a paid order. */
export function gloryRefund(paid: number, ordered: number, delivered: number) {
  if (delivered >= ordered) return 0;
  if (delivered <= 0) return round2(paid);
  return round2(paid - (paid / ordered) * delivered);
}
