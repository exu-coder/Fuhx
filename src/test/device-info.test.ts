import { describe, it, expect } from "vitest";
import { parseDevice } from "@/lib/device-info";

describe("parseDevice", () => {
  it("reads Android model", () => {
    const d = parseDevice("Mozilla/5.0 (Linux; Android 13; SM-A145F Build/TP1A) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36");
    expect(d).toEqual({ model: "SM-A145F", platform: "Android 13", browser: "Chrome" });
  });
  it("uses browser hint when UA is reduced", () => {
    const d = parseDevice("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/124 Mobile Safari/537.36", { model: "Redmi Note 12" });
    expect(d.model).toBe("Redmi Note 12");
  });
  it("detects iPhone", () => {
    expect(parseDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit Version/17 Safari/604").model).toBe("iPhone");
  });
});
