import { describe, it, expect } from "vitest";
import { parseApiDays, noBalanceShouldLock, NO_BALANCE_LOCK_MS, NO_BALANCE_WINDOW_MS } from "@/lib/api-rules";
import { customPrice, LIKE_STEP } from "@/lib/rules";

describe("API day parameter", () => {
  it("accepts any whole day count from 7 to 9999", () => {
    expect(parseApiDays("7")).toBe(7);
    expect(parseApiDays("29")).toBe(29);
    expect(parseApiDays("30")).toBe(30);
    expect(parseApiDays("9999")).toBe(9999);
  });
  it("rejects fewer than 7 days, more than 9999 and non-numbers", () => {
    expect(parseApiDays("3")).toBeNull();
    expect(parseApiDays("6")).toBeNull();
    expect(parseApiDays("0")).toBeNull();
    expect(parseApiDays("10000")).toBeNull();
    expect(parseApiDays("7.5")).toBeNull();
    expect(parseApiDays("-7")).toBeNull();
    expect(parseApiDays("abc")).toBeNull();
    expect(parseApiDays("")).toBeNull();
  });
  it("prices N days as N x the 220-like rate", () => {
    expect(customPrice(LIKE_STEP * 7, 4)).toBe(28);
    expect(customPrice(LIKE_STEP * 30, 4)).toBe(120);
  });
});

describe("no-balance API spam lock", () => {
  it("locks at 10 no-balance calls within 1 minute, for 5 minutes", () => {
    expect(noBalanceShouldLock(9)).toBe(false);
    expect(noBalanceShouldLock(10)).toBe(true);
    expect(NO_BALANCE_WINDOW_MS).toBe(60_000);
    expect(NO_BALANCE_LOCK_MS).toBe(300_000);
  });
});
