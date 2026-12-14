import { describe, expect, it } from "vitest";
import { hashPassword, passwordMatches, safeClientIp } from "@/lib/admin-crypto";

describe("admin password verification", () => {
  it("accepts the correct password via the scrypt hash secret and rejects wrong ones", () => {
    process.env["ADMIN_PANEL_PASSWORD_HASH"] = hashPassword("RABIYAFAYEZ");
    try {
      expect(passwordMatches("RABIYAFAYEZ")).toBe(true);
      expect(passwordMatches("rabiyafayez")).toBe(false);
      expect(passwordMatches("RABIYAFAYEZ ")).toBe(false);
    } finally {
      delete process.env["ADMIN_PANEL_PASSWORD_HASH"];
    }
  });

  it("falls back to the plain secret with a constant-time compare", () => {
    delete process.env["ADMIN_PANEL_PASSWORD_HASH"];
    process.env["ADMIN_PANEL_PASSWORD"] = "RABIYAFAYEZ";
    try {
      expect(passwordMatches("RABIYAFAYEZ")).toBe(true);
      expect(passwordMatches("RABIYAFAYEZ2")).toBe(false);
    } finally {
      delete process.env["ADMIN_PANEL_PASSWORD"];
    }
  });

  it("denies when no secret is configured or the hash is malformed", () => {
    delete process.env["ADMIN_PANEL_PASSWORD_HASH"];
    delete process.env["ADMIN_PANEL_PASSWORD"];
    expect(passwordMatches("RABIYAFAYEZ")).toBe(false);
    for (const bad of ["not-a-hash", "scrypt$16384$8$1$$", "scrypt$16384$8$1$zz$00"]) {
      process.env["ADMIN_PANEL_PASSWORD_HASH"] = bad;
      expect(passwordMatches("RABIYAFAYEZ")).toBe(false);
    }
    delete process.env["ADMIN_PANEL_PASSWORD_HASH"];
  });

  it("hashPassword output round-trips and uses a random salt", () => {
    const a = hashPassword("RABIYAFAYEZ");
    const b = hashPassword("RABIYAFAYEZ");
    expect(a).not.toBe(b);
    process.env["ADMIN_PANEL_PASSWORD_HASH"] = a;
    try {
      expect(passwordMatches("RABIYAFAYEZ")).toBe(true);
    } finally {
      delete process.env["ADMIN_PANEL_PASSWORD_HASH"];
    }
  });
});

describe("safeClientIp", () => {
  it("keeps valid IPv4/IPv6 literals and the first entry of a proxy chain", () => {
    expect(safeClientIp("203.0.113.9")).toBe("203.0.113.9");
    expect(safeClientIp("203.0.113.9, 10.0.0.1")).toBe("203.0.113.9");
    expect(safeClientIp("2001:db8::1")).toBe("2001:db8::1");
  });

  it("drops filter-injection attempts and junk so rate-limit queries cannot be corrupted", () => {
    expect(safeClientIp("1.1.1.1,ok.eq.true")).toBe("1.1.1.1");
    expect(safeClientIp(",ok.eq.true")).toBe("unknown");
    expect(safeClientIp("id.not.is.null")).toBe("unknown");
    expect(safeClientIp(null)).toBe("unknown");
    expect(safeClientIp("")).toBe("unknown");
  });
});
