import { describe, expect, it } from "vitest";
import { gloryAvailable, gloryPrice, gloryRefund, gloryWalletAllowed, GLORY_PACKAGES } from "@/lib/glory-rules";
describe("FFGlory credits", () => {
  it("offers 1, 2, 5, 10, 15 and 20 credit packages", () => expect([...GLORY_PACKAGES]).toEqual([1, 2, 5, 10, 15, 20]));
  it("charges a flat 85 taka per credit", () => { expect(gloryPrice(1, 85)).toBe(85); expect(gloryPrice(20, 85)).toBe(1700); expect(gloryPrice(5 * 3, 85)).toBe(1275); });
  it("locks packages above live stock", () => { expect(gloryAvailable(10, 9)).toBe(false); expect(gloryAvailable(5, 5)).toBe(true); expect(gloryAvailable(1, 0)).toBe(false); });
  it("refunds only the undelivered credits", () => { expect(gloryRefund(425, 5, 3)).toBe(170); expect(gloryRefund(425, 5, 0)).toBe(425); expect(gloryRefund(425, 5, 5)).toBe(0); });
});
describe("Glory wallet permission", () => {
  it("normal users may buy from wallet", () => expect(gloryWalletAllowed({ reseller: false, resellerWallet: false, telegram: false })).toBe(true));
  it("resellers are blocked from wallet by default", () => expect(gloryWalletAllowed({ reseller: true, resellerWallet: false, telegram: false })).toBe(false));
  it("resellers allowed by the owner may buy from wallet", () => expect(gloryWalletAllowed({ reseller: true, resellerWallet: true, telegram: false })).toBe(true));
  it("Telegram accounts stay instant-only even when allowed", () => expect(gloryWalletAllowed({ reseller: true, resellerWallet: true, telegram: true })).toBe(false));
  it("admin accounts (unlimited) may buy from wallet even when Telegram-linked", () => expect(gloryWalletAllowed({ reseller: false, resellerWallet: false, telegram: true, admin: true })).toBe(true));
});
