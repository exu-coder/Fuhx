import { describe, expect, it } from "vitest";
import { parseGraphics } from "@/lib/graphics";

describe("graphics engine", () => {
  it("uses the unified engine for new visitors", () => expect(parseGraphics(null)).toBe("high"));
  it("ignores old saved low choice", () => expect(parseGraphics("low")).toBe("high"));
});
