import { describe, it, expect } from "vitest";
import { isRepeatOrder } from "@/lib/rules";
describe("repeat order confirmation", () => {
  it("asks when the same item is ordered again within 10 seconds", () => {
    expect(isRepeatOrder({ key: "a", at: 1000 }, "a", 10_999)).toBe(true);
  });
  it("does not ask after 10 seconds", () => {
    expect(isRepeatOrder({ key: "a", at: 1000 }, "a", 11_000)).toBe(false);
  });
  it("does not ask for a different item or UID", () => {
    expect(isRepeatOrder({ key: "a", at: 1000 }, "b", 2000)).toBe(false);
  });
});
