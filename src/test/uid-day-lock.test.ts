import { describe, it, expect } from "vitest";
import { uidLockStatuses, quotaDayStart } from "@/lib/rules";
describe("UID daily lock", () => {
  it("0-like (refunded) hits lock the UID", () => { expect(uidLockStatuses).toContain("refunded"); expect(uidLockStatuses).toContain("completed"); });
  it("lock resets at 04:00 Dhaka", () => {
    expect(quotaDayStart(Date.parse("2026-10-21T21:59:00Z")).toISOString()).toBe("2026-10-20T22:00:00.000Z");
    expect(quotaDayStart(Date.parse("2026-10-21T22:00:00Z")).toISOString()).toBe("2026-10-21T22:00:00.000Z");
  });
});
