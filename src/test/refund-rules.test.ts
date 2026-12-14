import { describe, expect, it } from "vitest";
import { refundValue } from "@/lib/rules";
import { API_BURST } from "@/lib/api-rules";

describe("refund value uses the price actually paid", () => {
  it("normal user: 2000 likes for 40 tk, 1000 left -> 20 tk", () => expect(refundValue(40, 1000, 2000)).toBe(20));
  it("reseller: 2000 likes for 32 tk, 1000 left -> 16 tk", () => expect(refundValue(32, 1000, 2000)).toBe(16));
  it("rounds to paisa", () => expect(refundValue(10, 1, 3)).toBe(3.33));
  it("nothing left -> 0", () => expect(refundValue(40, 0, 2000)).toBe(0));
  it("never refunds more than paid", () => expect(refundValue(40, 5000, 2000)).toBe(40));
});

describe("API burst limit", () => {
  it("60 requests per 30 seconds, then 1 minute lock", () => expect(API_BURST).toEqual({ limit: 60, windowMs: 30000, lockMs: 60000 }));
});
