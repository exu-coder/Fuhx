import { describe, it, expect } from "vitest";
import { extractUid, mergeSaved, RECENT_TTL_MS } from "@/lib/uid-rules";

describe("uid rules", () => {
  it("reads UID after the label", () => expect(extractUid("Lv.46 35715\nUID: 11541929589 x")).toBe("11541929589"));
  it("never guesses from random numbers", () => expect(extractUid("like 35715 id 541929569")).toBeNull());
  it("returns null without a uid", () => expect(extractUid("PROFILE GALLERY")).toBeNull());
  it("checked UIDs expire after 24h, ordered ones stay", () => {
    const now = 10 * RECENT_TTL_MS;
    const r = mergeSaved([
      { uid: "111111111", nickname: "a", at: now - RECENT_TTL_MS - 1, source: "check" },
      { uid: "222222222", nickname: "b", at: now - 5 * RECENT_TTL_MS, source: "order" },
    ], now);
    expect(r.map((x) => x.uid)).toEqual(["222222222"]);
  });
  it("dedupes keeping newest", () => {
    const r = mergeSaved([
      { uid: "333333333", nickname: "old", at: 1, source: "order" },
      { uid: "333333333", nickname: "new", at: 2, source: "check" },
    ], 3);
    expect(r).toEqual([{ uid: "333333333", nickname: "new", at: 2, source: "check" }]);
  });
});
describe("uid ocr lookalikes", () => {
  it("fixes letters misread on game cards", () => expect(extractUid("Lv.46 J UID; TISA1929589 8")).toBe("11541929589"));
});

import { extractUid as ex2 } from "@/lib/uid-rules";
import { it as it2, expect as expect2 } from "vitest";
it2("reads UID when OCR drops or swaps label letters", () => {
  expect2(ex2("UIB: 2359121639 8")).toBe("2359121639");
  expect2(ex2("I0.2359121639 8")).toBe("2359121639");
  expect2(ex2("likes 10.23591216")).toBeNull();
});

it("reads UIDs with spaces or dashes between digits", () => {
  expect(extractUid("UID: 2359 1216 39")).toBe("2359121639");
  expect(extractUid("UID: 235-912-1639")).toBe("2359121639");
});
