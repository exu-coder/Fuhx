import { describe, expect, it } from "vitest";
import { isActiveStatus, pollWhileActive, POLL_MS } from "@/lib/poll-rules";

describe("poll rules", () => {
  it("polls every 10s while an order is processing", () => {
    expect(pollWhileActive([{ status: "completed" }, { status: "processing" }], (o) => isActiveStatus(o.status))).toBe(POLL_MS);
    expect(POLL_MS).toBe(10_000);
  });
  it("stops polling when every order is finished", () => {
    expect(pollWhileActive([{ status: "completed" }, { status: "refunded" }], (o) => isActiveStatus(o.status))).toBe(false);
  });
  it("does not poll with no orders", () => {
    expect(pollWhileActive<{ status: string }>([], (o) => isActiveStatus(o.status))).toBe(false);
    expect(pollWhileActive<{ status: string }>(undefined, (o) => isActiveStatus(o.status))).toBe(false);
  });
  it("treats pending as active and null as inactive", () => {
    expect(isActiveStatus("PENDING")).toBe(true);
    expect(isActiveStatus(null)).toBe(false);
  });
});
