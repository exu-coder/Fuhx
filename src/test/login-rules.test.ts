import { describe, it, expect } from "vitest";
import { shouldLock, LOGIN_LOCK_MS } from "@/lib/login-rules";
describe("login lock", () => {
  it("4 wrong passwords do not lock", () => expect(shouldLock(4)).toBe(false));
  it("5th wrong password locks", () => expect(shouldLock(5)).toBe(true));
  it("lock lasts 2 days", () => expect(LOGIN_LOCK_MS).toBe(172_800_000));
});
