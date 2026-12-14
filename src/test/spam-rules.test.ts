import { describe, it, expect, vi } from "vitest";
vi.mock("@tanstack/react-start/server", () => ({ getRequest: () => ({ headers: new Headers() }) }));
import { SPAM_RULES } from "@/lib/spam.server";

describe("spam rules", () => {
  it("alerts on 5 Add Money requests in 1 minute", () => {
    expect(SPAM_RULES["deposit"]).toMatchObject({ limit: 5, windowSec: 60 });
  });
});
