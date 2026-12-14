import { describe, it, expect } from "vitest";
import { canAdminRefund } from "@/lib/rules";
describe("admin refund rule", () => {
  it("blocks completed orders", () => expect(canAdminRefund({ status: "completed", delivered_likes: 200, price: 4, refunded_amount: 0 })).toBe(false));
  it("blocks completed with zero delivered", () => expect(canAdminRefund({ status: "completed", delivered_likes: 0, price: 4, refunded_amount: 0 })).toBe(false));
  it("allows failed with nothing delivered", () => expect(canAdminRefund({ status: "failed", delivered_likes: null, price: 4, refunded_amount: 0 })).toBe(true));
  it("blocks processing with some delivered", () => expect(canAdminRefund({ status: "processing", delivered_likes: 50, price: 4, refunded_amount: 0 })).toBe(false));
  it("blocks already refunded", () => expect(canAdminRefund({ status: "refunded", delivered_likes: 0, price: 4, refunded_amount: 4 })).toBe(false));
});
