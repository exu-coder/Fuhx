import { describe, it, expect } from "vitest";
import { autoLikeMissed } from "./autolike-report.server";

const day = "2026-12-03";
const afterCutoff = 6 * 60 + 15; // 06:15 BD
const beforeCutoff = 5 * 60 + 30; // 05:30 BD

describe("auto-like miss monitor", () => {
  it("alerts when the batch never ran and it is past 06:00 BD", () => {
    expect(autoLikeMissed(day, "2026-12-02", 0, null, afterCutoff)).toBe(true);
  });
  it("does not alert before 06:00 BD (batch may still be running)", () => {
    expect(autoLikeMissed(day, "2026-12-02", 0, null, beforeCutoff)).toBe(false);
  });
  it("does not alert when the batch ran (last_batch_day is today)", () => {
    expect(autoLikeMissed(day, day, 0, null, afterCutoff)).toBe(false);
  });
  it("does not alert when runs exist even if last_batch_day is stale", () => {
    expect(autoLikeMissed(day, "2026-12-02", 3, null, afterCutoff)).toBe(false);
  });
  it("alerts only once per day", () => {
    expect(autoLikeMissed(day, "2026-12-02", 0, day, afterCutoff)).toBe(false);
  });
  it("alerts again on a new day after a missed day", () => {
    expect(autoLikeMissed("2026-12-04", "2026-12-02", 0, day, afterCutoff)).toBe(true);
  });
});
