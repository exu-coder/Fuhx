/** A user is "paid" once they have ever funded the account: balance, spend, a Telegram-linked wallet, or one approved deposit. Lifetime: never reverts. */
export type PaidFacts = {
  balance: number | null | undefined;
  total_spend: number | null | undefined;
  telegram_id: string | null | undefined;
  approvedDeposits: number;
};

export function isPaidUser(f: PaidFacts): boolean {
  return Number(f.balance ?? 0) > 0 || Number(f.total_spend ?? 0) > 0 || !!f.telegram_id || f.approvedDeposits > 0;
}

/** Wallet button lock: only wallet payment with too little money, and never for owner-enabled credit accounts. */
export function walletShort(opts: { payment: string; balance: number; bonus: number; bonusUsable: boolean; price: number; credit: boolean; ready: boolean }): boolean {
  if (!opts.ready || opts.credit || opts.payment !== "wallet") return false;
  return opts.balance + (opts.bonusUsable ? opts.bonus : 0) < opts.price;
}
