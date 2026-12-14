import { describe, expect, it } from "vitest";
import { isProtectedNumber, smsInput } from "@/lib/sms-rules";

describe("admin number protection", () => {
  it("blocks 01000000000", () => expect(isProtectedNumber("01000000000")).toBe(true));
  it("blocks +8800000000000", () => expect(isProtectedNumber("+8800000000000")).toBe(true));
  it("server schema rejects it", () => expect(smsInput.safeParse({ number: "01000000000", message: "hi" }).success).toBe(false));
  it("allows other numbers", () => expect(smsInput.safeParse({ number: "01712345678", message: "hi" }).success).toBe(true));
});

import { normalizeBdNumber as nb, smsInput as si } from '@/lib/sms-rules';
describe('+880 normalization', () => {
  it('strips +88 so the API gets 01', () => {
    expect(nb('+8801712345678')).toBe('01712345678');
    expect(si.parse({ number: '+8801712345678', message: 'hi' }).number).toBe('01712345678');
  });
});
