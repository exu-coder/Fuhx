import { describe, it, expect } from "vitest";
import { pickStuckOrders, pruneReported, STUCK_ORDER_MINUTES } from "./stuck-rules";

const now = Date.parse("2026-11-18T06:00:00Z");
const at = (min: number) => new Date(now - min * 60_000).toISOString();

describe("stuck order alerts", () => {
  it("threshold is 10 minutes", () => expect(STUCK_ORDER_MINUTES).toBe(10));
  it("reports an order stuck 10+ minutes but not one stuck 9 minutes", () => {
    const rows = [{ id: 1, created_at: at(10) }, { id: 2, created_at: at(9) }];
    expect(pickStuckOrders(rows, [], now).map((r) => r.id)).toEqual([1]);
  });
  it("never reports the same order twice", () => {
    const rows = [{ id: 1, created_at: at(30) }, { id: 3, created_at: at(15) }];
    expect(pickStuckOrders(rows, [1], now).map((r) => r.id)).toEqual([3]);
  });
  it("forgets orders that are no longer processing", () => {
    expect(pruneReported([1, 2, 3], [2])).toEqual([2]);
  });
});
