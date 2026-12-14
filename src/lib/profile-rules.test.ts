import { describe, it, expect } from "vitest";
import { profileNameError, isProfileIcon } from "./profile-rules";
import { PROFILE_ICONS } from "./profile-icons";
describe("profile setup rules", () => {
  it("allows skipping the name", () => expect(profileNameError("   ")).toBe(false));
  it("rejects 1-char names", () => expect(profileNameError("a")).toBe(true));
  it("rejects names over 24 chars", () => expect(profileNameError("x".repeat(25))).toBe(true));
  it("accepts a normal name", () => expect(profileNameError("ARAFAT King")).toBe(false));
  it("ships the 66 owner icons, all server-acceptable", () => { expect(PROFILE_ICONS.length).toBe(66); expect(PROFILE_ICONS.every(isProfileIcon)).toBe(true); });
  it("rejects outside URLs", () => expect(isProfileIcon("https://evil.com/a.jpg")).toBe(false));
});
