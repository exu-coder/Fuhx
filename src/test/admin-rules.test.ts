import { describe, expect, it } from "vitest";
import { dhakaDate, dhakaDayStart, canApproveDevice, dailyAutoLikes } from "@/lib/rules";
describe("admin rules", () => {
  it("Dhaka day starts at 18:00 UTC", () => {
    expect(dhakaDate(Date.parse("2026-10-14T17:59:00Z"))).toBe("2026-10-14");
    expect(dhakaDate(Date.parse("2026-10-14T18:00:00Z"))).toBe("2026-10-15");
    expect(dhakaDayStart(Date.parse("2026-10-14T20:00:00Z")).toISOString()).toBe("2026-10-14T18:00:00.000Z");
  });
  it("allows at most 3 approved devices", () => {
    expect(canApproveDevice(2)).toBe(true);
    expect(canApproveDevice(3)).toBe(false);
  });
  it("caps auto-like at 220 per day", () => {
    expect(dailyAutoLikes(660)).toBe(220);
    expect(dailyAutoLikes(200)).toBe(200);
  });
});
import { parseLikesGiven, partialCharge, nextAutoLikeBatch } from "@/lib/rules";
describe("delivered-likes billing", () => {
  it("reads LikesGivenByAPI, falling back to after-before", () => {
    expect(parseLikesGiven({ LikesGivenByAPI: 170, LikesbeforeCommand: 1, LikesafterCommand: 2 })).toBe(170);
    expect(parseLikesGiven({ LikesGivenByAPI: 0, status: 2 })).toBe(0);
    expect(parseLikesGiven({ LikesbeforeCommand: 100, LikesafterCommand: 310 })).toBe(210);
    expect(parseLikesGiven({ "Token success": 75 })).toBe(0);
  });
  it("220 ordered: 200 or more delivered charges the full ৳4", () => {
    expect(partialCharge(4, 220, 200)).toEqual({ delivered: 200, charge: 4, refund: 0 });
    expect(partialCharge(4, 220, 210)).toEqual({ delivered: 210, charge: 4, refund: 0 });
  });
  it("220 ordered: below 200 charges at the 200-like rate", () => {
    expect(partialCharge(4, 220, 190)).toEqual({ delivered: 190, charge: 3.8, refund: 0.2 });
    expect(partialCharge(4, 220, 150)).toEqual({ delivered: 150, charge: 3, refund: 1 });
  });
  it("reseller price uses the same 200-like base", () => {
    expect(partialCharge(3, 220, 150)).toEqual({ delivered: 150, charge: 2.25, refund: 0.75 });
  });
  it("old 200-like orders keep plain proportional billing", () => {
    expect(partialCharge(4, 200, 190)).toEqual({ delivered: 190, charge: 3.8, refund: 0.2 });
  });
  it("refunds fully when nothing arrives and never overcharges", () => {
    expect(partialCharge(4, 220, 0)).toEqual({ delivered: 0, charge: 0, refund: 4 });
    expect(partialCharge(4, 220, 300)).toEqual({ delivered: 220, charge: 4, refund: 0 });
  });
  it("6000 package: day 1 counts, last batch only remainder", () => {
    expect(6000 - Math.min(nextAutoLikeBatch(6000), 190)).toBe(5810);
    expect(nextAutoLikeBatch(30)).toBe(30);
  });
});
