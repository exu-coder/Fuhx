import { describe, it, expect } from "vitest";
import { solveProof, checkProof, PROOF_WINDOW_MS } from "./proof";
describe("request proof", () => {
  it("accepts a fresh solved proof", async () => { const n = Date.now(); expect(await checkProof(await solveProof(n), n)).toBe(true); });
  it("rejects a captured proof after the window", async () => { const n = Date.now(); expect(await checkProof(await solveProof(n), n + PROOF_WINDOW_MS + 1)).toBe(false); });
  it("rejects a forged nonce", async () => { const n = Date.now(); expect(await checkProof(`${n}.1234567`, n)).toBe(false); });
  it("rejects missing proof", async () => { expect(await checkProof(undefined, Date.now())).toBe(false); });
});
