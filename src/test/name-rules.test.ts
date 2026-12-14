import { describe, expect, it } from "vitest";
import { isValidName, nameSchema } from "@/lib/name-rules";

describe("name rules", () => {
  it("accepts a 15 character name", () => { expect(isValidName("abcdefghijklmno")).toBe(true); });
  it("rejects a 16 character name", () => { expect(isValidName("abcdefghijklmnop")).toBe(false); });
  it("accepts Bengali names", () => { expect(isValidName("মোহাম্মদ শাকিব")).toBe(true); });
  it("rejects script injection", () => { expect(isValidName("<script>")).toBe(false); expect(nameSchema.safeParse("a<b>").success).toBe(false); });
});
