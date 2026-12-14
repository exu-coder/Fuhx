import { describe, expect, it } from "vitest";
import { parseLikeResponse, normalizeLikeResponseMap } from "@/lib/rules";

describe("like API response formats", () => {
  it("standard: uses LikesGivenByAPI when > 0", () => {
    expect(parseLikeResponse({ status: 1, LikesbeforeCommand: 18635, LikesafterCommand: 18735, LikesGivenByAPI: 100 })).toMatchObject({ kind: "delivered", delivered: 100 });
  });
  it("standard: falls back to after - before; status 2 is success", () => {
    expect(parseLikeResponse({ status: 2, LikesGivenByAPI: 0, LikesbeforeCommand: 100, LikesafterCommand: 149 }).delivered).toBe(49);
  });
  it("standard: token counts never count as likes", () => {
    expect(parseLikeResponse({ status: 1, LikesGivenByAPI: 0, LikesbeforeCommand: 5, LikesafterCommand: 5, "Token success": 95 })).toMatchObject({ kind: "zero", delivered: 0 });
  });
  it("standard: non-success status is api_failed", () => {
    expect(parseLikeResponse({ status: 0, LikesGivenByAPI: 100 }).kind).toBe("api_failed");
  });
  it("token format: delivered = Token success; 0 is a valid zero", () => {
    expect(parseLikeResponse({ "Token success": 95, "Token sent to server": 100, "total token on this api": 500 })).toMatchObject({ kind: "delivered", delivered: 95, format: "token" });
    expect(parseLikeResponse({ "Token success": 0, "Token sent to server": 100 }).kind).toBe("zero");
  });
  it("unknown shape or non-JSON is api_failed", () => {
    expect(parseLikeResponse(null).kind).toBe("api_failed");
    expect(parseLikeResponse({ message: "ok" }).kind).toBe("api_failed");
  });
  it("admin field mapping applies", () => {
    const m = normalizeLikeResponseMap({ status_field: "code", success_values: ["ok"], given_field: "sent" });
    expect(parseLikeResponse({ code: "ok", sent: 200 }, m).delivered).toBe(200);
  });
});
