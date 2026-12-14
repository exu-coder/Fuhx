import { describe, it, expect } from "vitest";
import { guestNeedsCheck, signedInNeedsCheck, isDevPreviewHost } from "@/lib/verify-policy";
import { dhakaDate } from "@/lib/rules";

describe("turnstile policy", () => {
  it("identifies the sandbox preview origin for bypass", () => {
    Object.defineProperty(window, "location", { value: { hostname: "id-preview--abc.lovable.app" }, configurable: true });
    expect(isDevPreviewHost()).toBe(true);
    expect(guestNeedsCheck("/")).toBe(false);
    Object.defineProperty(window, "location", { value: { hostname: "example.com" }, configurable: true });
    expect(isDevPreviewHost()).toBe(false);
  });
  it("guests are never shown the popup", () => {
    expect(guestNeedsCheck("/")).toBe(false);
    expect(guestNeedsCheck("/category/likes")).toBe(false);
  });
  it("signed-in users are never shown the robot check", () => {
    Object.defineProperty(window, "location", { value: { hostname: "example.com" }, configurable: true });
    expect(signedInNeedsCheck("/")).toBe(false);
    expect(signedInNeedsCheck("/add-money")).toBe(false);
  });
  it("daily check rolls over at Dhaka midnight", () => {
    expect(dhakaDate(Date.parse("2026-10-15T17:59:00Z"))).toBe("2026-10-15");
    expect(dhakaDate(Date.parse("2026-10-15T18:00:00Z"))).toBe("2026-10-16");
  });
});
