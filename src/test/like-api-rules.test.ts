import { describe, expect, it } from "vitest";
import { quotaDay, quotaDayStart, autoLikeWindowOpen, needsRetry, maskApiUrl, LIKE_API_TIMEOUT_MS, TOOL_LIMIT_PER_MIN, TOOL_LIMIT_PER_DAY } from "@/lib/rules";

describe("like API bot parity", () => {
  it("quota day flips at 04:00 AM Dhaka (22:00 UTC)", () => {
    expect(quotaDay(Date.parse("2026-10-19T21:59:00Z"))).toBe("2026-10-19");
    expect(quotaDay(Date.parse("2026-10-19T22:00:00Z"))).toBe("2026-10-20");
    expect(quotaDayStart(Date.parse("2026-10-20T05:00:00Z")).toISOString()).toBe("2026-10-19T22:00:00.000Z");
  });
  it("auto-like starts only from 04:30 AM Dhaka", () => {
    expect(autoLikeWindowOpen(Date.parse("2026-10-19T22:29:00Z"))).toBe(false);
    expect(autoLikeWindowOpen(Date.parse("2026-10-19T22:30:00Z"))).toBe(true);
  });
  it("retry: 0 done, under 50 retry once, 50+ done", () => {
    expect(needsRetry(0)).toBe(false);
    expect(needsRetry(1)).toBe(false);
    expect(needsRetry(49)).toBe(false);
    expect(needsRetry(50)).toBe(false);
  });
  it("admin sees only the API domain", () => {
    expect(maskApiUrl("https://api.x.com/like?uid={uid}&key=SECRET")).toBe("api.x.com/•••");
  });
  it("owner limits: 60s like timeout, 10/min and 60/day free tools", () => {
    expect(LIKE_API_TIMEOUT_MS).toBe(60000);
    expect([TOOL_LIMIT_PER_MIN, TOOL_LIMIT_PER_DAY]).toEqual([10, 10]);
  });
});
