import { describe, it, expect } from "vitest";
import { couponBonus } from "@/lib/rules";
describe("coupon bonus", () => {
  it("100% on 500 gives 500", () => expect(couponBonus({ bonus_type: "percent", bonus_value: 100, max_bonus: null }, 500)).toBe(500));
  it("percent is capped", () => expect(couponBonus({ bonus_type: "percent", bonus_value: 50, max_bonus: 100 }, 1000)).toBe(100));
  it("fixed bonus", () => expect(couponBonus({ bonus_type: "fixed", bonus_value: 30, max_bonus: null }, 200)).toBe(30));
});
