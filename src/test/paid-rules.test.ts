import { describe, expect, it } from "vitest";
import { isPaidUser, walletShort } from "@/lib/paid-rules";

const none = { balance: 0, total_spend: 0, telegram_id: null, approvedDeposits: 0 };
describe("recharge gate", () => {
  it("blocks accounts that never funded anything", () => { expect(isPaidUser(none)).toBe(false); });
  it("unlocks once with a balance", () => { expect(isPaidUser({ ...none, balance: 1 })).toBe(true); });
  it("stays unlocked after spending everything", () => { expect(isPaidUser({ ...none, total_spend: 50 })).toBe(true); });
  it("unlocks with one approved deposit", () => { expect(isPaidUser({ ...none, approvedDeposits: 1 })).toBe(true); });
  it("unlocks Telegram-linked wallets", () => { expect(isPaidUser({ ...none, telegram_id: "123" })).toBe(true); });
});
describe("wallet buy lock", () => {
  const base = { payment: "wallet", balance: 10, bonus: 0, bonusUsable: false, price: 20, credit: false, ready: true };
  it("locks wallet pay when balance is short", () => { expect(walletShort(base)).toBe(true); });
  it("allows when balance covers price", () => { expect(walletShort({ ...base, balance: 20 })).toBe(false); });
  it("bonus counts only when usable", () => {
    expect(walletShort({ ...base, bonus: 10 })).toBe(true);
    expect(walletShort({ ...base, bonus: 10, bonusUsable: true })).toBe(false);
  });
  it("never locks instant pay", () => { expect(walletShort({ ...base, payment: "instant" })).toBe(false); });
  it("never locks credit accounts", () => { expect(walletShort({ ...base, credit: true })).toBe(false); });
  it("does not lock before data is ready", () => { expect(walletShort({ ...base, ready: false })).toBe(false); });
});
