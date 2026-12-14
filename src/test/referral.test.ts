import { describe, it, expect } from "vitest";
import { referralCommission, cleanRefCode } from "@/lib/referral";

describe("referral", () => {
  it("pays 10% commission", () => { expect(referralCommission(60)).toBe(6); });
  it("pays commission only on the charged part after refunds", () => { expect(referralCommission(60, 20)).toBe(4); });
  it("rejects malformed codes", () => { expect(cleanRefCode("abc")).toBeNull(); expect(cleanRefCode("fhx12345678")).toBe("FHX12345678"); });
});
