import { describe, expect, it } from "vitest";
import { devicePurgeDue, DEVICE_PURGE_DAYS } from "./device-purge.server";

const DAY = 86400000;
const now = new Date("2026-12-04T03:30:00Z").getTime();

describe("devicePurgeDue", () => {
  it("due when never purged", () => {
    expect(devicePurgeDue(null, now)).toBe(true);
  });
  it("due when last purge was 5+ days ago", () => {
    expect(devicePurgeDue(new Date(now - DEVICE_PURGE_DAYS * DAY).toISOString(), now)).toBe(true);
    expect(devicePurgeDue(new Date(now - 6 * DAY).toISOString(), now)).toBe(true);
  });
  it("not due when last purge was under 5 days ago", () => {
    expect(devicePurgeDue(new Date(now - 4 * DAY).toISOString(), now)).toBe(false);
    expect(devicePurgeDue(new Date(now - 60_000).toISOString(), now)).toBe(false);
  });
  it("due on a bad timestamp (fail open, purge runs)", () => {
    expect(devicePurgeDue("not-a-date", now)).toBe(true);
  });
});
