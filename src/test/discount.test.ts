import { describe, it, expect } from "vitest";
import { likeCompareAt, tcpCompareAt, discountPct } from "@/lib/discount";
describe("display discounts", () => {
  it("220 likes ৳4 shows ৳7 crossed (43%)", () => { expect(likeCompareAt(4)).toBe(7); expect(discountPct(4, 7)).toBe(43); });
  it("TCP reference prices", () => { expect(tcpCompareAt("normal", 15, 200)).toBe(340); expect(tcpCompareAt("normal", 30, 300)).toBe(500); expect(tcpCompareAt("voice", 30, 600)).toBe(990); });
  it("like discounts stay 37-47%, never flat 50", () => { for (const p of [8, 12, 20, 40, 100, 123]) { const d = discountPct(p, likeCompareAt(p)); expect(d).toBeGreaterThanOrEqual(37); expect(d).toBeLessThanOrEqual(47); } });
});
