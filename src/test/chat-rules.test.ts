import { describe, it, expect } from "vitest";
import { DAILY_DM_LIMIT, DM_RETENTION_DAYS, dhakaDayStart } from "@/lib/rules";
describe("chat rules", () => {
  it("allows 20 messages per day", () => expect(DAILY_DM_LIMIT).toBe(20));
  it("keeps messages 7 days", () => expect(DM_RETENTION_DAYS).toBe(7));
  it("day starts at Dhaka midnight", () => expect(dhakaDayStart(Date.parse("2026-10-18T13:00:00Z")).toISOString()).toBe("2026-10-17T18:00:00.000Z"));
});
