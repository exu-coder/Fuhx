import { describe, it, expect } from "vitest";
import { en } from "@/i18n/en";
import { bn } from "@/i18n/bn";
import { translate } from "@/i18n";
import { step, tiltGravity, type Body } from "@/lib/gravity";

describe("language dictionaries", () => {
  it("Bangla and English have exactly the same keys", () => {
    expect(Object.keys(bn).sort()).toEqual(Object.keys(en).sort());
  });
  it("fills placeholders", () => {
    expect(translate("bn", "cat.pay", { n: 4 })).toBe("৳4 পে করুন");
    expect(translate("en", "cat.pay", { n: 4 })).toBe("Pay ৳4");
  });
});

describe("gravity physics", () => {
  it("cards stay inside the package box", () => {
    const bodies: Body[] = Array.from({ length: 6 }, (_, i) => ({ x: (i % 2) * 150, y: i * 40, w: 140, h: 120, vx: 400, vy: 0 }));
    const world = { width: 300, height: 400, gx: 0, gy: 1, restitution: 0.3 };
    for (let i = 0; i < 600; i++) step(bodies, world, 1 / 60);
    for (const b of bodies) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(300.01);
      expect(b.y + b.h).toBeLessThanOrEqual(400.01);
    }
  });
  it("tilting right pulls cards right; no sensor falls straight down", () => {
    expect(tiltGravity(45, 30).gx).toBeGreaterThan(0);
    expect(tiltGravity(null, null)).toEqual({ gx: 0, gy: 1 });
    expect(tiltGravity(-90, 0).gy).toBeLessThan(-0.9);
  });
});

describe("open-top gravity arena", () => {
  it("a card thrown upward leaves through the top and counts as gone", async () => {
    const { allGone } = await import("@/lib/gravity");
    const bodies: Body[] = [{ x: 0, y: 10, w: 50, h: 50, vx: 0, vy: -3000 }];
    const world = { width: 300, height: 400, gx: 0, gy: 1, restitution: 0.3 };
    for (let i = 0; i < 30; i++) step(bodies, world, 1 / 60);
    expect(bodies[0]!.gone).toBe(true);
    expect(allGone(bodies)).toBe(true);
  });
});
