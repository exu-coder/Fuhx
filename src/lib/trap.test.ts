import { describe, it, expect } from "vitest";
import { z } from "zod";
import { trap, TRAP_MSG } from "./trap";
describe("trap", () => {
  it("hides schema details from tampered input", () => {
    expect(() => trap(() => z.object({ a: z.number() }).parse({ a: "x" }))).toThrow(TRAP_MSG);
  });
  it("keeps owner-written Bangla messages for real users", () => {
    expect(() => trap(() => z.number().min(20, "সর্বনিম্ন ২০ টাকা").parse(5))).toThrow("সর্বনিম্ন ২০ টাকা");
  });
});
