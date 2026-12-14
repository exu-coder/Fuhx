import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 64;

/** Salted scrypt hash in the format scrypt$N$r$p$saltHex$hashHex. */
export function hashPassword(input: string, salt: Buffer = randomBytes(16)): string {
  const hash = scryptSync(input, salt, KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function verifyScrypt(input: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4] ?? "", "hex");
  const expected = Buffer.from(parts[5] ?? "", "hex");
  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p) || salt.length === 0 || expected.length !== KEYLEN) return false;
  const actual = scryptSync(input, salt, expected.length, { N: n, r, p });
  return timingSafeEqual(actual, expected);
}

/**
 * Verifies the admin password. Prefers the salted scrypt hash secret; falls back to
 * the legacy plain secret compared with a constant-time SHA-256 digest. Never exposes
 * the expected value — comparison only.
 */
export function passwordMatches(input: string): boolean {
  const storedHash = process.env["ADMIN_PANEL_PASSWORD_HASH"];
  if (storedHash) return verifyScrypt(input, storedHash);
  const expected = process.env["ADMIN_PANEL_PASSWORD"];
  if (!expected) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Keeps only a plausible IPv4/IPv6 literal; anything else (injection attempts) becomes "unknown". */
export function safeClientIp(raw: string | null | undefined): string {
  if (!raw) return "unknown";
  const first = raw.split(",")[0]?.trim() ?? "";
  return /^[0-9a-fA-F.:]{3,45}$/.test(first) ? first : "unknown";
}
