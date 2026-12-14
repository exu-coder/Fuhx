import { describe, it, expect } from "vitest";
import { skeletonFor } from "@/components/RouteSkeleton";

describe("page loading shimmer", () => {
  it("Add Money shows its own shimmer", () => expect(skeletonFor("/add-money")).toBe("add-money"));
  it("store pages never load blank", () => {
    for (const p of ["/", "/orders", "/account", "/memberships", "/category/ff-id-like", "/codes", "/sms"]) expect(skeletonFor(p)).not.toBeNull();
  });
});
