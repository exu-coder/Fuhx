import { describe, it, expect } from "vitest";
import { parseLikeBody, parseLikeResponse } from "@/lib/rules";
describe("concatenated provider JSON", () => {
  it("reads LikesGivenByAPI from the first object", () => {
    const t = '{"LikesGivenByAPI":200,"LikesafterCommand":27769,"LikesbeforeCommand":27569,"status":1}\n{"Token success":999,"Token sent to server":200}';
    expect(parseLikeResponse(parseLikeBody(t))).toEqual({ kind: "delivered", delivered: 200, format: "standard" });
  });
  it("returns null for non-JSON", () => { expect(parseLikeBody("oops")).toBeNull(); });
});
