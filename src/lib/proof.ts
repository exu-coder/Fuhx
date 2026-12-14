/** Request proof for paid actions: the real app solves a tiny time-bound puzzle (~1k hashes, a few ms) before each order/payment.
 *  Captured requests expire after the window; scripts without the app's puzzle code or headless browsers get the generic fake-offline error. */
import { createMiddleware } from "@tanstack/react-start";

export const PROOF_BITS = 10;
export const PROOF_WINDOW_MS = 120_000; // generous so slow 3G and wrong phone clocks still pass
const SALT = "fx-proof-v1";

async function sha(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
export function leadingZeroBits(b: Uint8Array): number {
  let n = 0;
  for (const x of b) { if (x === 0) { n += 8; continue; } n += Math.clz32(x) - 24; break; }
  return n;
}
export async function solveProof(ts: number, bits = PROOF_BITS): Promise<string> {
  for (let i = 0; i < 1_000_000; i++) if (leadingZeroBits(await sha(`${SALT}:${ts}:${i}`)) >= bits) return `${ts}.${i}`;
  return `${ts}.0`;
}
export async function checkProof(p: unknown, now: number, bits = PROOF_BITS): Promise<boolean> {
  if (typeof p !== "string" || !/^\d{10,14}\.\d{1,7}$/.test(p)) return false;
  const [t, n] = p.split(".");
  const ts = Number(t);
  if (Math.abs(now - ts) > PROOF_WINDOW_MS) return false;
  return leadingZeroBits(await sha(`${SALT}:${ts}:${n}`)) >= bits;
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _BOT_UA = /HeadlessChrome|PhantomJS|python-requests|curl\/|Wget|Go-http-client|okhttp|axios\/|node-fetch|Postman/i;

// Disabled on owner request: phone clock differences blocked real customers. Pass-through only.
export const requestProof = createMiddleware({ type: "function" }).server(async ({ next }) => next());
