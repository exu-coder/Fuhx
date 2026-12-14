import { describe, it, expect } from "vitest";
import { canChangeAvatar } from "@/lib/avatar-rules";
const day = 86400000;
describe("avatar 3-day limit", () => {
  const last = "2026-11-20T00:00:00Z", t = Date.parse(last);
  it("first change allowed", () => expect(canChangeAvatar(null, t)).toBe(true));
  it("blocked after 2 days", () => expect(canChangeAvatar(last, t + 2 * day)).toBe(false));
  it("allowed after 3 days", () => expect(canChangeAvatar(last, t + 3 * day)).toBe(true));
});
