import { describe, expect, it } from "vitest";
import { customLikesError, snapCustomLikes, rankFor, maskUid, weeklySpend, isValidCatalogProduct } from "@/lib/rules";

describe("custom likes", () => {
  it("never goes below 1540 (7 days) and snaps to a 220 multiple", () => {
    expect(snapCustomLikes(1000)).toBe(1540);
    expect(snapCustomLikes(1800)).toBe(1760);
  });
  it("rejects amounts below 1600 with the shop warning", () => {
    expect(customLikesError(1539)).toBe("1540 এর নিচে auto like নিতে পারবেন না !");
    expect(customLikesError(20)).toBe("1540 এর নিচে auto like নিতে পারবেন না !");
    expect(customLikesError(1540)).toBeNull();
  });
  it("snaps to nearest multiple of 220", () => {
    expect(snapCustomLikes(2080)).toBe(1980);
    expect(snapCustomLikes(2120)).toBe(2200);
  });
});

describe("ranks", () => {
  it("1359 Tk is Gold", () => expect(rankFor(1359).rank.name).toBe("Gold"));
  it("100,001 Tk is Grand Master", () => expect(rankFor(100001).rank.name).toBe("Grand Master"));
  it("0 Tk is Bronze", () => expect(rankFor(0).rank.name).toBe("Bronze"));
});

it("masks uid", () => expect(maskUid("8173310382")).toBe("8173****82"));

it("uses all eight spending tiers at their concrete entry amounts", () => {
  const amounts = [0, 101, 1001, 5001, 10001, 25001, 50001, 100001];
  expect(amounts.map((n) => rankFor(n).rank.name)).toEqual([
    "Bronze",
    "Silver",
    "Gold",
    "Platinum",
    "Diamond",
    "Heroic",
    "Master",
    "Grand Master",
  ]);
});
it("counts only completed orders from the last seven days in weekly spend", () => {
  const now = Date.parse("2026-10-14T12:00:00+06:00");
  expect(
    weeklySpend(
      [
        { price: 220, status: "completed", created_at: "2026-10-14T10:00:00+06:00" },
        { price: 100, status: "completed", created_at: "2026-10-07T12:00:00+06:00" },
        { price: 900, status: "refunded", created_at: "2026-10-13T12:00:00+06:00" },
        { price: 400, status: "completed", created_at: "2026-10-06T12:00:00+06:00" },
      ],
      now,
    ),
  ).toBe(320);
});
it("like products require a positive multiple of 220", () => {
  expect(isValidCatalogProduct(4, 220, "likes")).toBe(true);
  expect(isValidCatalogProduct(4, 200, "likes")).toBe(false);
  expect(isValidCatalogProduct(9, 221, "likes")).toBe(false);
  expect(isValidCatalogProduct(9, 0, "likes")).toBe(false);
});
it("manual categories support non-like products with a positive price", () => {
  expect(isValidCatalogProduct(50, 0, "manual")).toBe(true);
  expect(isValidCatalogProduct(0, 0, "manual")).toBe(false);
});
import { BD_PHONE, normalizePhone } from "@/lib/rules";
describe("signup phone", () => {
  it("accepts 11-digit BD mobile", () => { expect(BD_PHONE.test("01712345678")).toBe(true); });
  it("rejects wrong prefix or length", () => { expect(BD_PHONE.test("01212345678")).toBe(false); expect(BD_PHONE.test("0171234567")).toBe(false); });
  it("normalizes +880", () => { expect(normalizePhone("+880 1712-345678")).toBe("01712345678"); });
});

import { toEnglishDigits } from "@/lib/rules";
describe("custom likes digits", () => {
  it("converts Bangla digits and strips letters", () => {
    expect(toEnglishDigits("১৫৪০")).toBe("1540");
    expect(toEnglishDigits("১5৪0ক")).toBe("1540");
  });
});

import { isSupportOpen } from "@/lib/rules";
describe("support hours (Dhaka 8AM-12AM)", () => {
  it("opens at 08:00 Dhaka", () => expect(isSupportOpen(new Date("2026-10-15T02:00:00Z"))).toBe(true));
  it("closed at 07:59 Dhaka", () => expect(isSupportOpen(new Date("2026-10-15T01:59:00Z"))).toBe(false));
  it("open at 23:59 Dhaka", () => expect(isSupportOpen(new Date("2026-10-15T17:59:00Z"))).toBe(true));
  it("closed at 00:00 Dhaka", () => expect(isSupportOpen(new Date("2026-10-15T18:00:00Z"))).toBe(false));
});

import { customPrice, instantFirstBatch, shiftPointer, isMissedToday } from "@/lib/rules";
describe("220-like pricing", () => {
  it("charges ৳4 per 220 likes", () => {
    expect(customPrice(1760, 4)).toBe(32);
    expect(customPrice(3300, 4)).toBe(60);
    expect(customPrice(6600, 4)).toBe(120);
  });
  it("sends the first 200 instantly for every multi-day order", () => {
    expect(instantFirstBatch(1600)).toBe(true);
    expect(instantFirstBatch(220)).toBe(false);
    expect(instantFirstBatch(3000)).toBe(true);
  });
  it("force transfer wraps around", () => {
    expect(shiftPointer(7, 8, 1)).toBe(0);
    expect(shiftPointer(0, 8, -1)).toBe(7);
  });
  it("missed only means zero likes today", () => {
    expect(isMissedToday(0)).toBe(true);
    expect(isMissedToday(150)).toBe(false);
  });
});

import { resellerLikePrice } from "@/lib/rules";
describe("reseller like price", () => {
  it("charges reseller rate per 220 likes", () => expect(resellerLikePrice(4, 220, 3)).toBe(3));
  it("scales to membership total likes", () => expect(resellerLikePrice(120, 6600, 3)).toBe(90));
  it("never exceeds normal price", () => expect(resellerLikePrice(4, 220, 5)).toBe(4));
});

import { customPrice as cp2, snapCustomLikes as snap2, resellerLikePrice as rp2 } from "@/lib/rules";
describe("1 lakh custom likes", () => {
  it("99880 likes at ৳4 costs ৳1816", () => expect(cp2(99880, 4)).toBe(1816));
  it("100000 likes at ৳4 costs ৳1800", () => expect(cp2(snap2(100000), 4)).toBe(1800));
  it("reseller 1 lakh uses 450 units", () => expect(rp2(1800, 100000, 3)).toBe(1350));
});
