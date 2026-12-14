import { describe, expect, it } from "vitest";
import { remainderRefund } from "@/lib/rules";
describe("auto-like remainder refund", () => {
  it("151 left keeps sending (no refund)", () => expect(remainderRefund(32, 151, 1600)).toBe(0));
  it("150 left is refunded at paid price", () => expect(remainderRefund(32, 150, 1600)).toBe(3));
  it("20 left of 1600 at ৳32 refunds ৳0.40", () => expect(remainderRefund(32, 20, 1600)).toBe(0.4));
  it("reseller paid price is used", () => expect(remainderRefund(28.8, 60, 1600)).toBe(1.08));
});
