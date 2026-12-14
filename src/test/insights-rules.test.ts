import { describe, expect, it } from "vitest";
import { lockSecondsLeft, orderNet, periodStart, rankSpenders } from "@/lib/insights-rules";

describe("orderNet", () => {
  it("counts price minus refund", () => expect(orderNet(28, 8, "completed")).toBe(20));
  it("fully refunded order counts 0", () => expect(orderNet(4, 4, "refunded")).toBe(0));
  it("failed and merged orders count 0", () => {
    expect(orderNet(10, 0, "failed")).toBe(0);
    expect(orderNet(10, 0, "merged")).toBe(0);
  });
});

describe("rankSpenders", () => {
  it("ranks by total spend, highest first, and limits the list", () => {
    const r = rankSpenders([
      { user_id: "a", amount: 10 }, { user_id: "b", amount: 50 }, { user_id: "a", amount: 45 }, { user_id: "c", amount: 1 },
    ], 2);
    expect(r).toEqual([{ userId: "a", spent: 55, orders: 2 }, { userId: "b", spent: 50, orders: 1 }]);
  });
  it("leaves out zero-spend rows", () => expect(rankSpenders([{ user_id: "a", amount: 0 }], 10)).toEqual([]));
});

describe("periodStart", () => {
  it("today starts at Dhaka midnight", () => {
    // 2026-12-01 01:57 UTC = 07:57 Dhaka -> Dhaka midnight = 2026-11-30 18:00 UTC
    expect(periodStart("today", Date.parse("2026-12-01T01:57:00Z"))?.toISOString()).toBe("2026-11-30T18:00:00.000Z");
  });
  it("all time has no start", () => expect(periodStart("all")).toBeNull());
});

describe("lockSecondsLeft", () => {
  const now = Date.parse("2026-12-01T00:05:00Z");
  it("active 5-minute lock reports seconds left", () => expect(lockSecondsLeft("2026-12-01T00:03:00Z", 300_000, now)).toBe(180));
  it("expired lock reports 0", () => expect(lockSecondsLeft("2026-12-01T00:00:00Z", 60_000, now)).toBe(0));
});
