import { describe, expect, it } from "vitest";
import { googleReturnUrl, usesManagedGoogleAuth } from "./google-auth-rules";

describe("Google OAuth hosting", () => {
  it("uses direct OAuth on external Workers hosting", () => {
    expect(usesManagedGoogleAuth("https://example.workers.dev", false)).toBe(false);
    expect(usesManagedGoogleAuth("https://fflikesbd.shop", false)).toBe(false);
  });
  it("preserves managed OAuth in the editor and Lovable hosting", () => {
    expect(usesManagedGoogleAuth("http://localhost:8080", true)).toBe(true);
    expect(usesManagedGoogleAuth("https://example.lovable.app", false)).toBe(true);
  });
  it("returns to a public same-origin page, never directly to a protected account", () => {
    expect(googleReturnUrl("https://example.workers.dev")).toBe("https://example.workers.dev/auth");
    expect(googleReturnUrl("https://fflikesbd.shop")).toBe("https://fflikesbd.shop/auth");
  });
});