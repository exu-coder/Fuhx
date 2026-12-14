import { describe, it, expect } from "vitest";
import { isLikeLimitResponse, instantLikesClosed, quotaDay } from "@/lib/rules";
describe("like API limit", () => {
  it("detects key limit 429 body", () => expect(isLikeLimitResponse(200, { error: "Daily/Total Limit reached for this key.", status: 429, remains: "(0/100)" })).toBe(true));
  it("detects all-main-APIs 503 body", () => expect(isLikeLimitResponse(503, { error: "All main APIs are limit-over or detached. Try later.", status: 503 })).toBe(true));
  it("normal success is not a limit", () => expect(isLikeLimitResponse(200, { status: 1, LikesGivenByAPI: 100 })).toBe(false));
  it("closes instant orders the same quota day", () => expect(instantLikesClosed(quotaDay())).toBe(true));
  it("reopens after the 04:00 reset", () => {
    const hit = Date.parse("2026-10-21T21:00:00Z"); // 03:00 Dhaka 22nd -> quota day 21st
    expect(instantLikesClosed(quotaDay(hit), Date.parse("2026-10-21T22:01:00Z"))).toBe(false); // 04:01 Dhaka
  });
});
