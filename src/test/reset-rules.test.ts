import { describe, expect, it } from "vitest";
import { resetDecision } from "@/lib/reset-rules";

describe("forgot password limits", () => {
  it("allows the first send", () => { expect(resetDecision(0, 0, null)).toBe("send"); });
  it("allows the second send of the day", () => { expect(resetDecision(1, 0, Date.now() - 120_000)).toBe("send"); });
  it("blocks the third send of the day", () => { expect(resetDecision(2, 0, null)).toBe("blocked"); });
  it("bans on the 5th blocked attempt", () => {
    expect(resetDecision(2, 3, null)).toBe("blocked");
    expect(resetDecision(2, 4, null)).toBe("ban");
  });
  it("enforces 60s gap between sends", () => { expect(resetDecision(1, 0, Date.now() - 10_000)).toBe("cooldown"); });
});
