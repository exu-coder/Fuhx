import { describe, it, expect } from "vitest";
import { findCachedCheck } from "@/lib/uid-rules";
const now = 1_000_000_000_000, H = 3600_000;
describe("24h UID name cache", () => {
  it("reuses a name checked 23h ago", () => { expect(findCachedCheck([{ uid: "11541929589", nickname: "Kai", at: now - 23 * H, source: "check" }], "11541929589", now)?.nickname).toBe("Kai"); });
  it("calls again after 24h", () => { expect(findCachedCheck([{ uid: "11541929589", nickname: "Kai", at: now - 24 * H, source: "check" }], "11541929589", now)).toBeNull(); });
  it("ignores other UIDs", () => { expect(findCachedCheck([{ uid: "123456789", nickname: "Kai", at: now, source: "check" }], "11541929589", now)).toBeNull(); });
});
